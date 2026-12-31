import { Router } from 'express'
import Organization from '../models/Organization.js'
import Batch from '../models/Batch.js'
import User from '../models/User.js'
import Student from '../models/Student.js'
import ApiResponse from '../utils/ApiResponse.js'
import ApiError from '../utils/ApiError.js'
import { z } from 'zod'
import { protectMobile } from '../utils/phoneProtection.js'
import { email, mobile, name, parse } from '../utils/validation.js'

const router = Router()

const profile = z.strictObject({
  name,
  email: z.string().trim().pipe(z.union([email, z.literal('')])),
  mobile: z.union([z.literal(''), mobile]),
})

router.patch('/profile', async (req, res) => {
  const changes = parse(profile, req.body)
  const update = { name: changes.name, email: changes.email || undefined }
  const unset = {}
  if (changes.mobile) Object.assign(update, protectMobile(changes.mobile))
  else Object.assign(unset, { mobile: 1, mobileEncrypted: 1 })
  if (!update.email) { delete update.email; unset.email = 1 }
  const user = await User.findOneAndUpdate({ _id: req.user._id, role: 'SUPER_ADMIN', status: 'ACTIVE' },
    { $set: update, ...(Object.keys(unset).length && { $unset: unset }) }, { returnDocument: 'after', runValidators: true })
  if (!user) throw new ApiError(403, 'Super admin account unavailable.')
  res.json(new ApiResponse('Profile updated', user.toJSON()))
})

router.get('/dashboard', async (_req, res) => {
  const [totalOrganizations, activeOrganizations, inactiveOrganizations, totalTeachers, totalBatches,
    activeBatches, totalStudents, recentOrganizations, recentBatches] = await Promise.all([
    Organization.countDocuments(),
    Organization.countDocuments({ status: 'ACTIVE' }),
    Organization.countDocuments({ status: 'INACTIVE' }),
    User.countDocuments({ role: 'TEACHER' }),
    Batch.countDocuments(),
    Batch.countDocuments({ status: 'ACTIVE' }),
    Student.countDocuments({ status: { $ne: 'DELETED' } }),
    Organization.find().sort({ createdAt: -1 }).limit(5).select('name organizationCode type status createdAt').lean(),
    Batch.find().sort({ createdAt: -1 }).limit(5).select('name batchCode type status organizationId createdAt')
      .populate('organizationId', 'name').lean(),
  ])
  res.json(new ApiResponse('Dashboard retrieved', {
    totalOrganizations, activeOrganizations, inactiveOrganizations, totalTeachers, totalBatches,
    activeBatches, totalStudents, recentOrganizations, recentBatches,
  }))
})

export default router
