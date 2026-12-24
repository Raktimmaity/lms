import bcrypt from 'bcryptjs'
import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import User from '../models/User.js'
import Organization from '../models/Organization.js'
import Student from '../models/Student.js'
import StudentPushSubscription from '../models/StudentPushSubscription.js'
import { canSignInToOrganization, requireCsrf } from '../middleware/auth.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { loadLoginBranding } from '../utils/loginBranding.js'
import { transaction } from '../utils/management.js'
import { accountUsername, phoneHash, phoneUsernamePrefix } from '../utils/phoneProtection.js'
import { mobile, parse, password } from '../utils/validation.js'

const credential = z.string().min(1).refine((value) => Buffer.byteLength(value) <= 72)
const organizationCodeSchema = z.string().trim().regex(/^[A-Za-z0-9_-]{1,120}$/, 'Invalid organization login link.')
const loginSchema = z.strictObject({
  identifier: z.string().trim().min(1).max(80), password: credential, organizationCode: organizationCodeSchema.optional(),
})
const changeSchema = z.strictObject({ currentPassword: credential, newPassword: password })
const dummyHash = bcrypt.hashSync('timing-placeholder', 12)

export default function authRoutes(session) {
  const router = Router()
  const loginLimit = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 12, skipSuccessfulRequests: true,
    standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_req, _res, next) => next(new ApiError(429, 'Too many login attempts. Try again later.')),
  })

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })

  router.get('/organizations/:code', async (req, res) => {
    const organizationCode = parse(organizationCodeSchema, req.params.code)
    const branding = await loadLoginBranding(organizationCode)
    res.json(new ApiResponse('Organization login retrieved', branding))
  })

  router.post('/login', loginLimit, async (req, res) => {
    if (req.get('X-LMS-Client') !== 'web' || !req.is('application/json')) {
      throw new ApiError(403, 'Use the application login form.')
    }
    const { identifier, password, organizationCode } = parse(loginSchema, req.body)
    const login = identifier.toLowerCase()
    let user
    if (!login.startsWith(phoneUsernamePrefix)) {
      user = await User.findOne({ username: accountUsername(login) }).select('+passwordHash +tokenVersion')
      const normalized = mobile.safeParse(identifier)
      if (!user && normalized.success) {
        if (normalized.data !== login) {
          user = await User.findOne({ username: accountUsername(normalized.data) }).select('+passwordHash +tokenVersion')
        }
        if (!user) {
          const matches = await User.find({ mobile: phoneHash(normalized.data) }).limit(2).select('+passwordHash +tokenVersion')
          if (matches.length === 1) [user] = matches
        }
      }
    }

    const correct = await bcrypt.compare(password, user?.passwordHash ?? dummyHash)
    if (!correct || user?.status !== 'ACTIVE') throw new ApiError(401, 'Invalid username or password.')
    const organization = organizationCode && await Organization.findOne({ organizationCode, status: 'ACTIVE' })
      .select('organizationCode teacherAccountId')
    if (organizationCode && !(await canSignInToOrganization(user, organization))) {
      throw new ApiError(401, 'Invalid username or password for this organization.')
    }
    if (!organizationCode && user.role !== 'SUPER_ADMIN') {
      throw new ApiError(403, 'Sign in using your organization’s login link.')
    }
    user.lastLogin = new Date()
    await user.save()
    const deviceSession = await session.create(user, organization)
    res.json(new ApiResponse('Signed in', {
      user, csrfToken: session.issue(res, deviceSession), organizationCode: organization?.organizationCode, organizationId: organization?._id,
    }))
  })

  router.use(session.authenticate, requireCsrf)
  router.get('/me', async (req, res) => {
    await session.upgrade(req, res)
    res.json(new ApiResponse('Session restored', {
      user: req.user, csrfToken: req.csrfToken, organizationCode: req.loginOrganization?.organizationCode, organizationId: req.loginOrganization?._id,
    }))
  })

  router.post('/logout', async (req, res) => {
    const endpoint = req.body?.pushEndpoint
    if (req.loginOrganization && typeof endpoint === 'string' && endpoint.length <= 2048) {
      const organizationId = req.loginOrganization._id
      if (req.user.role === 'STUDENT') {
        const student = await Student.findOne({ organizationId, userId: req.user._id }).select('_id').lean()
        if (student) await StudentPushSubscription.deleteOne({ organizationId, studentId: student._id, endpoint })
      } else if (req.user.role === 'TEACHER') {
        await StudentPushSubscription.deleteOne({ organizationId, teacherId: req.user._id, endpoint })
      }
    }
    await session.revoke(req, res)
    res.json(new ApiResponse('Signed out'))
  })

  router.patch('/change-password', async (req, res) => {
    const { currentPassword, newPassword } = parse(changeSchema, req.body)
    const user = await User.findById(req.user._id).select('+passwordHash')
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new ApiError(400, 'Current password is incorrect.')
    }
    if (currentPassword === newPassword) throw new ApiError(400, 'Choose a different password.')
    const passwordHash = await bcrypt.hash(newPassword, 12)
    const { updated, deviceSession } = await transaction(async (mongoSession) => {
      const updated = await User.findOneAndUpdate(
        { _id: req.user._id, tokenVersion: req.user.tokenVersion, status: 'ACTIVE' },
        { $set: { passwordHash, mustChangePassword: false }, $inc: { tokenVersion: 1 } },
        { returnDocument: 'after', session: mongoSession },
      ).select('+tokenVersion')
      if (!updated) throw new ApiError(401, 'Your session expired. Sign in again.', { code: 'SESSION_UNAVAILABLE' })
      const deviceSession = await session.create(updated, req.loginOrganization, mongoSession)
      return { updated, deviceSession }
    })
    res.json(new ApiResponse('Password updated', {
      user: updated, csrfToken: session.issue(res, deviceSession), organizationCode: req.loginOrganization?.organizationCode, organizationId: req.loginOrganization?._id,
    }))
  })

  return router
}
