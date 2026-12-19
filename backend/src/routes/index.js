import { Router } from 'express'
import { authorize, requireCsrf, requirePasswordChanged, sessionTools } from '../middleware/auth.js'
import { cacheDashboardRead, cacheRead } from '../middleware/readCache.js'
import ApiResponse from '../utils/ApiResponse.js'
import authRoutes from './authRoutes.js'
import { roomEntryRoutes } from './batchAccessRoutes.js'
import batchRoutes from './batchRoutes.js'
import dashboardRoutes from './dashboardRoutes.js'
import healthRoutes from './healthRoutes.js'
import organizationRoutes from './organizationRoutes.js'
import organizationWorkspaceRoutes from './organizationWorkspaceRoutes.js'
import studentPortalRoutes from './studentPortalRoutes.js'
import teacherRoutes from './teacherRoutes.js'

export default function apiRoutes(env) {
  const router = Router()
  const session = sessionTools(env)
  const adminAuth = [session.authenticate, authorize('SUPER_ADMIN'), requirePasswordChanged, requireCsrf]
  const admin = [...adminAuth, cacheRead]

  router.get('/', (_req, res) => res.json(new ApiResponse('Welcome to the English Tuition LMS API')))
  router.use('/health', healthRoutes)
  router.use('/room-invitations', roomEntryRoutes(env))
  router.use('/auth', authRoutes(session))
  router.use('/organizations', admin, organizationRoutes)
  router.use('/organization', session.authenticate, authorize('TEACHER'), requirePasswordChanged, requireCsrf, organizationWorkspaceRoutes)
  router.use('/student', session.authenticate, authorize('STUDENT'), requirePasswordChanged, requireCsrf, studentPortalRoutes)
  router.use('/teachers', admin, teacherRoutes)
  router.use('/batches', adminAuth, cacheDashboardRead, batchRoutes)
  router.use('/super-admin', adminAuth, cacheDashboardRead, dashboardRoutes)
  return router
}
