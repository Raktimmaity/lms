import { Router } from 'express'
import { authorize, requireCsrf, requirePasswordChanged, sessionTools } from '../middleware/auth.js'
import ApiResponse from '../utils/ApiResponse.js'
import authRoutes from './authRoutes.js'
import batchRoutes from './batchRoutes.js'
import dashboardRoutes from './dashboardRoutes.js'
import healthRoutes from './healthRoutes.js'
import organizationRoutes from './organizationRoutes.js'
import teacherRoutes from './teacherRoutes.js'

export default function apiRoutes(env) {
  const router = Router()
  const session = sessionTools(env)
  const admin = [session.authenticate, authorize('SUPER_ADMIN'), requirePasswordChanged, requireCsrf]

  router.get('/', (_req, res) => res.json(new ApiResponse('Welcome to the English Tuition LMS API')))
  router.use('/health', healthRoutes)
  router.use('/auth', authRoutes(session))
  router.use('/organizations', admin, organizationRoutes)
  router.use('/teachers', admin, teacherRoutes)
  router.use('/batches', admin, batchRoutes)
  router.use('/super-admin', admin, dashboardRoutes)
  return router
}
