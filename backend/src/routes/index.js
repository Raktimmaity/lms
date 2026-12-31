import { Router } from 'express'
import { authorize, requireCsrf, requirePasswordChanged, sessionTools } from '../middleware/auth.js'
import { cacheDashboardRead, cacheRead } from '../middleware/readCache.js'
import ApiResponse from '../utils/ApiResponse.js'
import Organization from '../models/Organization.js'
import authRoutes from './authRoutes.js'
import { roomEntryRoutes } from './batchAccessRoutes.js'
import batchRoutes from './batchRoutes.js'
import dashboardRoutes from './dashboardRoutes.js'
import healthRoutes from './healthRoutes.js'
import organizationRoutes from './organizationRoutes.js'
import organizationWorkspaceRoutes from './organizationWorkspaceRoutes.js'
import studentPortalRoutes from './studentPortalRoutes.js'
import teacherRoutes from './teacherRoutes.js'
import supportRoutes from './supportRoutes.js'
import announcementRoutes from './announcementRoutes.js'
import nativePushRoutes from './nativePushRoutes.js'

export default function apiRoutes(env) {
  const router = Router()
  const session = sessionTools(env)
  const adminAuth = [session.authenticate, authorize('SUPER_ADMIN'), requirePasswordChanged, requireCsrf]
  const admin = [...adminAuth, cacheRead]

  router.get('/', (_req, res) => res.json(new ApiResponse('Welcome to the English Tuition LMS API')))
  router.use('/health', healthRoutes)
  router.use('/room-invitations', roomEntryRoutes(env))
  router.use('/auth', authRoutes(session))
  router.use('/support', session.authenticate, requirePasswordChanged, requireCsrf, supportRoutes)
  router.use('/announcements', session.authenticate, requirePasswordChanged, requireCsrf, announcementRoutes)
  router.use('/native-push', session.authenticate, requirePasswordChanged, requireCsrf, nativePushRoutes)
  router.get('/organizations/:id/notification-logo', async (req, res) => {
    const { id } = req.params
    if (!/^[a-f\d]{24}$/i.test(id)) return res.sendStatus(404)
    const organization = await Organization.findOne({ _id: id, status: 'ACTIVE' })
      .select('logo uploadedLogo').lean()
    if (!organization) return res.sendStatus(404)
    const uploaded = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(organization.uploadedLogo || '')
    res.set('Cross-Origin-Resource-Policy', 'cross-origin')
    if (uploaded) {
      return res.set('Cache-Control', 'public, max-age=300')
        .type(uploaded[1]).send(Buffer.from(uploaded[2], 'base64'))
    }
    if (/^https?:\/\//i.test(organization.logo || '')) return res.redirect(organization.logo)
    return res.sendStatus(404)
  })
  router.use('/organizations', admin, organizationRoutes)
  router.use('/organization', session.authenticate, authorize('TEACHER'), requirePasswordChanged, requireCsrf, organizationWorkspaceRoutes)
  router.use('/student', session.authenticate, authorize('STUDENT'), requirePasswordChanged, requireCsrf, studentPortalRoutes)
  router.use('/teachers', admin, teacherRoutes)
  router.use('/batches', adminAuth, cacheDashboardRead, batchRoutes)
  router.use('/super-admin', adminAuth, cacheDashboardRead, dashboardRoutes)
  return router
}
