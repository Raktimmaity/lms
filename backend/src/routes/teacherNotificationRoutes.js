import { Router } from 'express'
import { z } from 'zod'
import StudentNotification from '../models/StudentNotification.js'
import ApiResponse from '../utils/ApiResponse.js'
import { objectId, paginate, paging, parse } from '../utils/validation.js'
import browserPushRoutes from './browserPushRoutes.js'

const router = Router()
const pageQuery = z.strictObject({ page: paging.page, limit: paging.limit })

router.use('/notifications', (req, res, next) => {
  req.notificationScope = { organizationId: req.organizationId, teacherId: req.user._id }
  res.set('Cache-Control', 'private, no-store')
  next()
}, browserPushRoutes)

router.get('/notifications', async (req, res) => {
  const scope = req.notificationScope
  const [notifications, unread] = await Promise.all([
    paginate(StudentNotification, scope, parse(pageQuery, req.query), 'title detail view readAt createdAt'),
    StudentNotification.countDocuments({ ...scope, readAt: null }),
  ])
  res.json(new ApiResponse('Notifications retrieved', { ...notifications, unread }))
})

router.patch('/notifications/read-all', async (req, res) => {
  await StudentNotification.updateMany({ ...req.notificationScope, readAt: null }, { $set: { readAt: new Date() } })
  res.json(new ApiResponse('Notifications marked as read'))
})

router.patch('/notifications/:id/read', async (req, res) => {
  const _id = parse(objectId, req.params.id)
  await StudentNotification.updateOne({ ...req.notificationScope, _id, readAt: null }, { $set: { readAt: new Date() } })
  res.json(new ApiResponse('Notification marked as read'))
})

export default router
