import { Router } from 'express'
import Organization from '../models/Organization.js'
import Batch from '../models/Batch.js'
import User from '../models/User.js'
import Student from '../models/Student.js'
import ApiResponse from '../utils/ApiResponse.js'

const router = Router()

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
