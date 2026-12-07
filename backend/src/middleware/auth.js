import { randomBytes, timingSafeEqual } from 'node:crypto'
import jwt from 'jsonwebtoken'
import User from '../models/User.js'
import Organization from '../models/Organization.js'
import Membership from '../models/OrganizationMembership.js'
import ApiError from '../utils/ApiError.js'

const issuer = 'english-tuition-lms'

export async function accountIsActive(user) {
  if (user?.status !== 'ACTIVE') return false
  if (user.role !== 'TEACHER') return true
  return !(await Organization.exists({ teacherAccountId: user._id, status: 'INACTIVE' }))
}

export function sessionTools(env) {
  const cookieName = env.NODE_ENV === 'production' ? '__Host-lms_session' : 'lms_session'
  const cookie = { httpOnly: true, sameSite: 'lax', secure: env.NODE_ENV === 'production', path: '/' }

  return {
    issue(res, user) {
      const csrfToken = randomBytes(32).toString('hex')
      const token = jwt.sign({ version: user.tokenVersion, csrf: csrfToken }, env.JWT_SECRET, {
        subject: String(user._id), issuer, algorithm: 'HS256', expiresIn: env.JWT_EXPIRES_IN,
      })
      res.cookie(cookieName, token, { ...cookie, maxAge: env.JWT_EXPIRES_IN * 1000 })
      return csrfToken
    },
    clear(res) {
      res.clearCookie(cookieName, cookie)
    },
    async authenticate(req, res, next) {
      let claims
      try {
        claims = jwt.verify(req.cookies[cookieName], env.JWT_SECRET, { issuer, algorithms: ['HS256'] })
      } catch {
        throw new ApiError(401, 'Your session is unavailable or expired. Sign in again.')
      }

      const user = await User.findById(claims.sub).select('+tokenVersion')
      if (user?.tokenVersion !== claims.version || !(await accountIsActive(user))) {
        throw new ApiError(401, 'Your session is unavailable or expired. Sign in again.')
      }

      res.set('Cache-Control', 'no-store')
      req.user = user
      req.csrfToken = claims.csrf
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
