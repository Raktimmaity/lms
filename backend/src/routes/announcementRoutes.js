import { Router } from 'express'
import { z } from 'zod'
import Announcement from '../models/Announcement.js'
import Organization from '../models/Organization.js'
import OrganizationMembership from '../models/OrganizationMembership.js'
import { recordStudentNotification, recordTeacherNotification } from '../utils/studentNotifications.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { objectId, paginate, paging, parse } from '../utils/validation.js'

const router = Router()
const page = z.strictObject({ page: paging.page, limit: paging.limit })
const announcement = z.strictObject({
  title: z.string().trim().min(1, 'Enter a title.').max(120),
  message: z.string().trim().min(1, 'Write the announcement.').max(3000),
})
const fields = 'organizationId authorId authorName authorRole title message createdAt'

// Super admin sees everything; everyone else sees global announcements and their organization's.
function readScope(req) {
  if (req.user.role === 'SUPER_ADMIN') return { deletedAt: null }
  return { deletedAt: null, organizationId: { $in: [null, req.loginOrganization._id] } }
}

router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store')
  next()
})

router.get('/', async (req, res) => {
  const result = await paginate(Announcement, readScope(req), parse(page, req.query), fields)
  if (req.user.role === 'SUPER_ADMIN') await Announcement.populate(result.items, { path: 'organizationId', select: 'name' })
  result.items = result.items.map((item) => ({ ...item, mine: String(item.authorId) === String(req.user._id), authorId: undefined }))
  res.json(new ApiResponse('Announcements retrieved', result))
})

router.post('/', async (req, res) => {
  const { role } = req.user
  if (!['SUPER_ADMIN', 'TEACHER'].includes(role)) throw new ApiError(403, 'Only admins and teachers can post announcements.')
  const created = await Announcement.create({
    ...parse(announcement, req.body),
    organizationId: role === 'TEACHER' ? req.loginOrganization._id : null,
    authorId: req.user._id, authorName: req.user.name, authorRole: role,
  })
  res.status(201).json(new ApiResponse('Announcement posted', { _id: created._id }))
  // Also add it to students' notification lists and send push alerts. Posting does not wait for this.
  void notifyStudents(created).catch((error) => console.error('Announcement notification failed', error))
})

router.delete('/:id', async (req, res) => {
  const filter = { _id: parse(objectId, req.params.id), deletedAt: null }
  if (req.user.role === 'TEACHER') Object.assign(filter, { authorId: req.user._id, organizationId: req.loginOrganization._id })
  else if (req.user.role !== 'SUPER_ADMIN') throw new ApiError(403, 'You cannot delete announcements.')
  const removed = await Announcement.findOneAndUpdate(filter, { $set: { deletedAt: new Date() } }).select('_id').lean()
  if (!removed) throw new ApiError(404, 'Announcement not found.')
  res.json(new ApiResponse('Announcement deleted'))
})

async function notifyStudents({ _id, organizationId, authorId, authorRole, title }) {
  const organizations = organizationId ? [organizationId] : await Organization.distinct('_id', { status: 'ACTIVE' })
  for (const id of organizations) {
    await recordStudentNotification({
      organizationId: id, reminderKey: `announcement/${_id}`, title: 'New announcement', detail: title, view: 'support',
    })
  }
  // Super admin announcements also reach every teacher's notification list and devices.
  if (authorRole !== 'SUPER_ADMIN') return
  const teachers = await OrganizationMembership.find({ organizationId: { $in: organizations }, status: 'ACTIVE' })
    .select('organizationId userId').lean()
  for (const { organizationId: id, userId } of teachers) {
    if (String(userId) === String(authorId)) continue
    await recordTeacherNotification({
      organizationId: id, teacherId: userId, reminderKey: `announcement/${_id}`,
      title: 'New announcement', detail: title, view: 'support',
    })
  }
}

export default router
