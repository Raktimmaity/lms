import bcrypt from 'bcryptjs'
import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import User from '../models/User.js'
import { accountIsActive, requireCsrf } from '../middleware/auth.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { mobile, parse, password } from '../utils/validation.js'

const credential = z.string().min(1).refine((value) => Buffer.byteLength(value) <= 72)
const loginSchema = z.strictObject({ identifier: z.string().trim().min(1).max(80), password: credential })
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

  router.post('/login', loginLimit, async (req, res) => {
    if (req.get('X-LMS-Client') !== 'web' || !req.is('application/json')) {
      throw new ApiError(403, 'Use the application login form.')
    }
    const { identifier, password } = parse(loginSchema, req.body)
    let user = await User.findOne({ username: identifier.toLowerCase() }).select('+passwordHash +tokenVersion')
    if (!user) {
      const normalized = mobile.safeParse(identifier)
      if (normalized.success) {
        user = await User.findOne({ username: normalized.data }).select('+passwordHash +tokenVersion')
        if (!user) {
          const matches = await User.find({ mobile: normalized.data }).limit(2).select('+passwordHash +tokenVersion')
          if (matches.length === 1) [user] = matches
        }
      }
    }

    const correct = await bcrypt.compare(password, user?.passwordHash ?? dummyHash)
    if (!correct || !(await accountIsActive(user))) throw new ApiError(401, 'Invalid username or password.')
    user.lastLogin = new Date()
    await user.save()
    res.json(new ApiResponse('Signed in', { user, csrfToken: session.issue(res, user) }))
  })

  router.use(session.authenticate, requireCsrf)
  router.get('/me', (req, res) => {
    res.json(new ApiResponse('Session restored', { user: req.user, csrfToken: req.csrfToken }))
  })

  router.post('/logout', async (req, res) => {
    await User.updateOne({ _id: req.user._id, tokenVersion: req.user.tokenVersion }, { $inc: { tokenVersion: 1 } })
    session.clear(res)
    res.json(new ApiResponse('Signed out'))
  })

  router.patch('/change-password', async (req, res) => {
    const { currentPassword, newPassword } = parse(changeSchema, req.body)
    const user = await User.findById(req.user._id).select('+passwordHash')
    if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new ApiError(400, 'Current password is incorrect.')
    }
    if (currentPassword === newPassword) throw new ApiError(400, 'Choose a different password.')
    const updated = await User.findOneAndUpdate(
      { _id: req.user._id, tokenVersion: req.user.tokenVersion, status: 'ACTIVE' },
      { $set: { passwordHash: await bcrypt.hash(newPassword, 12), mustChangePassword: false }, $inc: { tokenVersion: 1 } },
      { returnDocument: 'after' },
    ).select('+tokenVersion')
    if (!updated) throw new ApiError(401, 'Your session expired. Sign in again.')
    res.json(new ApiResponse('Password updated', { user: updated, csrfToken: session.issue(res, updated) }))
  })

  return router
}
