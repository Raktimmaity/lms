import cookieParser from 'cookie-parser'
import { Server } from 'socket.io'
import { sessionTools } from '../middleware/auth.js'
import Student from '../models/Student.js'
import StudentNotification from '../models/StudentNotification.js'
import SupportTicket from '../models/SupportTicket.js'
import Announcement from '../models/Announcement.js'
import { isClientOrigin } from './clientOrigin.js'

const roomFor = ({ organizationId, studentId, teacherId }) =>
  teacherId ? `teacher-notifications:${organizationId}:${teacherId}` : `student-notifications:${organizationId}:${studentId}`
const supportAdmins = 'support:admins'
const organizationAnnouncements = (organizationId) => `announcements:${organizationId}`
const supportTeachers = (organizationId) => `support:teachers:${organizationId}`
const supportReporter = (organizationId, userId) => `support:reporter:${organizationId}:${userId}`

export function createNotificationSocket(server, env) {
  const session = sessionTools(env)
  const io = new Server(server, {
    path: '/api/socket.io',
    cors: { origin: (origin, callback) => callback(null, isClientOrigin(env, origin)), credentials: true },
    allowRequest: (req, callback) => callback(null, !req.headers.origin || isClientOrigin(env, req.headers.origin)),
  })
  io.engine.use(cookieParser())
  io.use(async (socket, next) => {
    try {
      const req = socket.request
      await session.authenticate(req, { set() {} }, () => {})
      if (req.user.mustChangePassword || !['STUDENT', 'TEACHER', 'SUPER_ADMIN'].includes(req.user.role)) {
        return next(new Error('Notification session required.'))
      }
      if (req.user.role === 'SUPER_ADMIN') {
        socket.data.rooms = [supportAdmins]
        return next()
      }
      const organizationId = req.loginOrganization._id
      const reporter = supportReporter(organizationId, req.user._id)
      if (req.user.role === 'TEACHER') {
        socket.data.rooms = [roomFor({ organizationId, teacherId: req.user._id }), reporter, supportTeachers(organizationId), organizationAnnouncements(organizationId)]
        return next()
      }
      const student = await Student.findOne({
        organizationId, userId: req.user._id, status: { $nin: ['BLOCKED', 'DELETED'] },
      }).select('_id').lean()
      if (!student) return next(new Error('Student session required.'))
      socket.data.rooms = [roomFor({ organizationId, studentId: student._id }), reporter, organizationAnnouncements(organizationId)]
      next()
    } catch {
      next(new Error('Student session required.'))
    }
  })
  io.on('connection', (socket) => {
    socket.join(socket.data.rooms)
    socket.emit('notifications:ready')
  })

  let stopping = false
  function watchChanges(model, field, projection, onChange) {
    let stream
    let retry
    function watch() {
      if (stopping || stream) return
      const current = model.watch([
        { $match: { $or: [
          { operationType: 'insert' },
          { operationType: 'update', [`updateDescription.updatedFields.${field}`]: { $exists: true } },
        ] } },
        { $project: { operationType: 1, ...projection } },
      ], { fullDocument: 'updateLookup' })
      stream = current
      current.on('change', onChange)
      function restart() {
        if (stopping || stream !== current) return
        stream = null
        void current.close().catch(() => {})
        retry = setTimeout(watch, 5000).unref()
      }
      current.on('error', restart)
      current.on('close', restart)
      current.on('end', restart)
    }
    return { watch, close() { clearTimeout(retry); return stream?.close() } }
  }

  const notifications = watchChanges(StudentNotification, 'readAt', {
    'fullDocument.organizationId': 1, 'fullDocument.studentId': 1, 'fullDocument.teacherId': 1,
  }, ({ fullDocument, operationType }) => {
    if (fullDocument) io.to(roomFor(fullDocument)).emit('notifications:changed', operationType === 'insert')
  })
  const support = watchChanges(SupportTicket, 'status', {
    'fullDocument.organizationId': 1, 'fullDocument.reporterId': 1, 'fullDocument.kind': 1,
  }, ({ fullDocument, operationType }) => {
    if (!fullDocument) return
    const { organizationId, reporterId, kind } = fullDocument
    const newTicket = operationType === 'insert'
    const reporter = supportReporter(organizationId, reporterId)
    const audience = kind === 'feedback' ? [supportAdmins, supportTeachers(organizationId)] : [supportAdmins]
    io.to(audience).except(reporter).emit('support:changed', newTicket ? kind : null)
    io.to(reporter).emit('support:changed', newTicket ? null : 'status')
  })
  // Global announcements go to every connected user; organization ones to its members and the admins.
  const announcements = watchChanges(Announcement, 'deletedAt', {
    'fullDocument.organizationId': 1,
  }, ({ fullDocument, operationType }) => {
    if (!fullDocument) return
    const event = operationType === 'insert' ? 'new' : null
    if (!fullDocument.organizationId) io.emit('announcements:changed', event)
    else io.to([organizationAnnouncements(fullDocument.organizationId), supportAdmins]).emit('announcements:changed', event)
  })

  return {
    watch() { notifications.watch(); support.watch(); announcements.watch() },
    async close() {
      stopping = true
      await Promise.allSettled([notifications.close(), support.close(), announcements.close(), io.close()])
    },
  }
}
