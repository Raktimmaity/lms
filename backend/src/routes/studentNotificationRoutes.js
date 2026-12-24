import { Router } from 'express'
import { z } from 'zod'
import Student from '../models/Student.js'
import StudentNotification, { notificationViews } from '../models/StudentNotification.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { objectId, paginate, paging, parse } from '../utils/validation.js'
import { studentWorkspace } from '../utils/studentWorkspace.js'

import browserPushRoutes from './browserPushRoutes.js'

const router = Router()
const pageQuery = z.strictObject({ page: paging.page, limit: paging.limit })
router.use('/notifications', async (req, _res, next) => {
  const organizationId = req.loginOrganization._id
  const student = await Student.findOne({
    organizationId, userId: req.user._id, status: { $nin: ['BLOCKED', 'DELETED'] },
  }).select('_id').lean()
  if (!student) throw new ApiError(403, 'Your student account is unavailable.')
  req.notificationScope = { organizationId, studentId: student._id }
  next()
})

router.get('/notifications', async (req, res) => {
  const page = parse(pageQuery, req.query)
  const { classes } = await studentWorkspace(req.user._id, null, req.loginOrganization._id)
  const scope = {
    ...req.notificationScope,
    $or: [{ batchId: null }, { batchId: { $in: classes.map(({ _id }) => _id) } }],
  }
  const [notifications, counts] = await Promise.all([
    paginate(StudentNotification, scope, page, 'title detail view scheduleChange classSlot readAt createdAt'),
    StudentNotification.aggregate([
      { $match: { ...scope, readAt: null } },
      { $group: { _id: '$view', count: { $sum: 1 } } },
    ]),
  ])
  const unreadByView = Object.fromEntries(counts.map(({ _id, count }) => [_id, count]))
  const unread = counts.reduce((total, { count }) => total + count, 0)
  res.json(new ApiResponse('Notifications retrieved', { ...notifications, unread, unreadByView }))
})

router.use('/notifications', browserPushRoutes)

router.patch('/notifications/read-all', async (req, res) => {
  await StudentNotification.updateMany({ ...req.notificationScope, readAt: null }, { $set: { readAt: new Date() } })
  res.json(new ApiResponse('Notifications marked as read'))
})

router.patch('/notifications/views/:view/read', async (req, res) => {
  const view = parse(z.enum(notificationViews), req.params.view)
  await StudentNotification.updateMany({ ...req.notificationScope, view, readAt: null }, { $set: { readAt: new Date() } })
  res.json(new ApiResponse('Section notifications marked as read'))
})

router.patch('/notifications/:id/read', async (req, res) => {
  const _id = parse(objectId, req.params.id)
  await StudentNotification.updateOne({ ...req.notificationScope, _id, readAt: null }, { $set: { readAt: new Date() } })
  res.json(new ApiResponse('Notification marked as read'))
})

export default router
