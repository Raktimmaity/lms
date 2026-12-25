import { Router } from 'express'
import { z } from 'zod'
import DeviceSession from '../models/DeviceSession.js'
import Student from '../models/Student.js'
import ApiError from '../utils/ApiError.js'
import { parse } from '../utils/validation.js'

const router = Router()
const body = z.strictObject({
  token: z.string().min(1).max(4096).regex(/^\S+$/),
  platform: z.enum(['android', 'ios']),
})

router.put('/', async (req, res) => {
  const { token, platform } = parse(body, req.body)
  const organizationId = req.loginOrganization?._id
  if (!organizationId) throw new ApiError(403, 'Push registration is unavailable.')
  const teacher = req.user.role === 'TEACHER'
  const student = req.user.role === 'STUDENT' && await Student.findOne({
    organizationId, userId: req.user._id, status: 'ACTIVE',
  }).select('_id').lean()
  if (!teacher && !student) throw new ApiError(403, 'Push registration is unavailable.')
  const scope = { _id: req.deviceSession._id, organizationId, userId: req.user._id,
    revoked: { $ne: true }, expiresAt: { $gt: new Date() } }
  const current = await DeviceSession.findOne(scope).select('+nativePush').lean()
  if (!current) throw new ApiError(401, 'Sign in again to register this device.')
  const recipient = teacher ? { teacherId: req.user._id } : { studentId: student._id }
  const recipientField = teacher ? 'teacherId' : 'studentId'
  try {
    if (current.nativePush?.token !== token) {
      await DeviceSession.updateMany({ _id: { $ne: scope._id }, 'nativePush.token': token }, { $unset: { nativePush: 1 } })
    }
    const live = { ...scope, expiresAt: { $gt: new Date() } }
    const updated = await DeviceSession.updateOne({
      ...live, $or: [
        { 'nativePush.token': { $ne: token } },
        { 'nativePush.platform': { $ne: platform } },
        { [`nativePush.${recipientField}`]: { $ne: recipient[recipientField] } },
      ],
    }, { $set: { nativePush: { token, platform, ...recipient, enabledAt: new Date() } } })
    if (!updated.matchedCount && !(await DeviceSession.exists(live))) {
      throw new ApiError(401, 'Sign in again to register this device.')
    }
  } catch (error) {
    if (error.code === 11000) throw new ApiError(409, 'Device registration changed. Try again.')
    throw error
  }
  res.sendStatus(204)
})

router.delete('/', async (req, res) => {
  const { token } = parse(body, req.body)
  await DeviceSession.updateOne({
    _id: req.deviceSession._id, userId: req.user._id, organizationId: req.loginOrganization?._id,
    'nativePush.token': token,
  }, { $unset: { nativePush: 1 } })
  res.sendStatus(204)
})

export default router
