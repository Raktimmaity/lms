import cookieParser from 'cookie-parser'
import { Server } from 'socket.io'
import { sessionTools } from '../middleware/auth.js'
import Student from '../models/Student.js'
import StudentNotification from '../models/StudentNotification.js'

const roomFor = ({ organizationId, studentId, teacherId }) =>
  teacherId ? `teacher-notifications:${organizationId}:${teacherId}` : `student-notifications:${organizationId}:${studentId}`

export function createNotificationSocket(server, env) {
  const session = sessionTools(env)
  const io = new Server(server, {
    path: '/api/socket.io',
    cors: { origin: env.CLIENT_URL, credentials: true },
    allowRequest: (req, callback) => callback(null, !req.headers.origin || req.headers.origin === env.CLIENT_URL),
  })
  io.engine.use(cookieParser())
  io.use(async (socket, next) => {
    try {
      const req = socket.request
      await session.authenticate(req, { set() {} }, () => {})
      if (req.user.mustChangePassword || !['STUDENT', 'TEACHER'].includes(req.user.role)) {
        return next(new Error('Notification session required.'))
      }
      const organizationId = req.loginOrganization._id
      if (req.user.role === 'TEACHER') {
        socket.data.notificationRoom = roomFor({ organizationId, teacherId: req.user._id })
        return next()
      }
      const student = await Student.findOne({
        organizationId, userId: req.user._id, status: { $nin: ['BLOCKED', 'DELETED'] },
      }).select('_id').lean()
      if (!student) return next(new Error('Student session required.'))
      socket.data.notificationRoom = roomFor({ organizationId, studentId: student._id })
      next()
    } catch {
      next(new Error('Student session required.'))
    }
  })
  io.on('connection', (socket) => {
    socket.join(socket.data.notificationRoom)
    socket.emit('notifications:ready')
  })

  let stream
  let retry
  let stopping = false
  function watch() {
    if (stopping) return
    const current = StudentNotification.watch([
      { $match: { $or: [
        { operationType: 'insert' },
        { operationType: 'update', 'updateDescription.updatedFields.readAt': { $exists: true } },
      ] } },
      { $project: { operationType: 1, 'fullDocument.organizationId': 1, 'fullDocument.studentId': 1, 'fullDocument.teacherId': 1 } },
    ], { fullDocument: 'updateLookup' })
    stream = current
    current.on('change', ({ fullDocument, operationType }) => {
      if (fullDocument) io.to(roomFor(fullDocument)).emit('notifications:changed', operationType === 'insert')
    })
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

  return {
    watch,
    async close() {
      stopping = true
      clearTimeout(retry)
      await Promise.allSettled([stream?.close(), io.close()])
    },
  }
}
