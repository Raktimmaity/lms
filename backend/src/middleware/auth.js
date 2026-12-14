import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import Organization from '../models/Organization.js'
import Membership from '../models/OrganizationMembership.js'
import Student from '../models/Student.js'
import DeviceSession from '../models/DeviceSession.js'
import ApiError from '../utils/ApiError.js'

const issuer = 'english-tuition-lms'
const day = 24 * 60 * 60 * 1000
const sessionLifetime = 400 * day
const opaqueToken = /^[a-f0-9]{64}$/
const sessionId = (token) => createHash('sha256').update(token).digest('hex')
const unavailable = (message = 'Your session is unavailable or expired. Sign in again.') =>
  new ApiError(401, message, { code: 'SESSION_UNAVAILABLE' })

export async function canSignInToOrganization(user, organization) {
  if (user?.status !== 'ACTIVE' || !organization) return false
  if (user.role === 'STUDENT') {
    return Boolean(await Student.exists({
      userId: user._id, organizationId: organization._id, status: { $nin: ['BLOCKED', 'DELETED'] },
    }))
  }
  if (user.role !== 'TEACHER') return false
  if (organization.teacherAccountId) {
    if (!organization.teacherAccountId.equals(user._id)) return false
  } else if (await Organization.exists({ teacherAccountId: user._id })) return false
  return Boolean(await Membership.exists({ userId: user._id, organizationId: organization._id, status: 'ACTIVE' }))
}

export function sessionTools(env) {
  const cookieName = env.NODE_ENV === 'production' ? '__Host-lms_session' : 'lms_session'
  const cookie = { httpOnly: true, sameSite: 'lax', secure: env.NODE_ENV === 'production', path: '/' }

  function setCookie(res, token, expiresAt) {
    res.cookie(cookieName, token, { ...cookie, expires: expiresAt })
  }

  return {
    async create(user, organization, mongoSession) {
      const token = randomBytes(32).toString('hex')
      const [record] = await DeviceSession.create([{
        _id: sessionId(token), userId: user._id, organizationId: organization?._id,
        version: user.tokenVersion, csrf: randomBytes(32).toString('hex'), expiresAt: new Date(Date.now() + sessionLifetime),
      }], { session: mongoSession })
      return { token, expiresAt: record.expiresAt, csrf: record.csrf }
    },
    issue(res, { token, expiresAt, csrf }) {
      setCookie(res, token, expiresAt)
      return csrf
    },
    async upgrade(req, res) {
      if (!req.legacySession) return
      const record = await DeviceSession.findOneAndUpdate({ _id: req.deviceSession._id }, {
        $setOnInsert: { ...req.deviceSession, expiresAt: new Date(Date.now() + sessionLifetime) },
      }, { upsert: true, returnDocument: 'after' }).lean()
      if (record.revoked || record.expiresAt.getTime() <= Date.now()) throw unavailable()
      setCookie(res, req.sessionToken, record.expiresAt)
    },
    async revoke(req, res) {
      const { _id, ...record } = req.deviceSession
      if (opaqueToken.test(req.sessionToken)) {
        await DeviceSession.deleteOne({ _id })
      } else {
        // A legacy JWT can still verify after logout, so retain its revocation through its expiry.
        await DeviceSession.updateOne({ _id }, { $set: { revoked: true }, $setOnInsert: record }, { upsert: true })
      }
      res.clearCookie(cookieName, cookie)
    },
    async authenticate(req, res, next) {
      res.set('Cache-Control', 'no-store')
      const token = req.cookies?.[cookieName]
      if (typeof token !== 'string' || token.length > 1024) throw unavailable()
      const _id = sessionId(token)
      const now = Date.now()
      let record = await DeviceSession.findById(_id).lean()
      if (!record && !opaqueToken.test(token)) {
        let claims
        try {
          claims = jwt.verify(token, env.JWT_SECRET, { issuer, algorithms: ['HS256'] })
        } catch {
          throw unavailable()
        }
        record = {
          _id, userId: claims.sub, organizationId: claims.organizationId,
          version: claims.version, csrf: claims.csrf, expiresAt: new Date(claims.exp * 1000),
        }
        req.legacySession = true
      }
      if (!record || record.revoked || !(record.expiresAt.getTime() > now)) throw unavailable()

      const user = await User.findById(record.userId).select('+tokenVersion')
      if (user?.tokenVersion !== record.version || user?.status !== 'ACTIVE') throw unavailable()

      if (user.role !== 'SUPER_ADMIN') {
        const organization = record.organizationId && await Organization.findOne({
          _id: record.organizationId, status: 'ACTIVE',
        }).select('organizationCode teacherAccountId')
        if (!(await canSignInToOrganization(user, organization))) {
          throw unavailable('Your organization session is unavailable. Sign in again using its login link.')
        }
        req.loginOrganization = organization
      }

      if (!req.legacySession && typeof res.cookie === 'function' && record.expiresAt.getTime() - now < sessionLifetime - 30 * day) {
        const renewed = await DeviceSession.findOneAndUpdate({ _id, expiresAt: record.expiresAt, revoked: { $ne: true } }, {
          $set: { expiresAt: new Date(now + sessionLifetime) },
        }, { returnDocument: 'after' }).lean()
        if (renewed) setCookie(res, token, renewed.expiresAt)
      }
      req.user = user
      req.csrfToken = record.csrf
      req.deviceSession = record
      req.sessionToken = token
      next()
    },
  }
}

export function requireCsrf(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  const token = req.get('X-CSRF-Token') || ''
  if (!/^[a-f0-9]{64}$/.test(token) || !timingSafeEqual(Buffer.from(token), Buffer.from(req.csrfToken))) {
    throw new ApiError(403, 'The security token is invalid. Refresh the page and try again.')
  }
  next()
}

export function requirePasswordChanged(req, _res, next) {
  if (req.user.mustChangePassword) throw new ApiError(403, 'Change your temporary password to continue.')
  next()
}

export function authorize(role) {
  return (req, _res, next) => {
    if (req.user.role !== role) throw new ApiError(403, 'You do not have permission to access this resource.')
    next()
  }
}

export async function requireOrganizationAccess(user, organizationId) {
  const organization = await Organization.findOne({ _id: organizationId, status: 'ACTIVE' })
  if (!organization || !(await Membership.exists({ userId: user._id, organizationId, status: 'ACTIVE' }))) {
    throw new ApiError(403, 'This organization is unavailable to your account.')
  }
  return organization
}
