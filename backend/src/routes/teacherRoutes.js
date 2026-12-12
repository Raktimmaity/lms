import bcrypt from 'bcryptjs'
import { Router } from 'express'
import { z } from 'zod'
import User, { statuses } from '../models/User.js'
import Batch from '../models/Batch.js'
import Organization from '../models/Organization.js'
import Membership from '../models/OrganizationMembership.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { groupBy } from '../utils/groupBy.js'
import { lockOrganization, lockTeacher, transaction } from '../utils/management.js'
import { accountUsername, protectMobile, protectUsername, publicUserPhones } from '../utils/phoneProtection.js'
import { email, literalSearch, mobile, name, objectId, paginate, paging, parse, password, primarySubject, username } from '../utils/validation.js'

const router = Router()
const schema = z.strictObject({
  name, username, email, mobile, password, primarySubject: primarySubject.default('English'),
  organizationIds: z.array(objectId).min(1).max(50).transform((ids) => [...new Set(ids.map((id) => id.toLowerCase()))].sort()),
})
const listQuery = z.strictObject({ ...paging, organizationId: objectId.optional(), membershipStatus: z.enum(statuses).optional() })

router.post('/', async (req, res) => {
  const { password, organizationIds, username: login, mobile: number, ...values } = parse(schema, req.body)
  const passwordHash = await bcrypt.hash(password, 12)
  const teacher = await transaction(async (session) => {
    for (const id of organizationIds) {
      const organization = await lockOrganization(id, session)
      if (organization.teacherAccountId) {
        throw new ApiError(409, 'This organization already has its own teacher login.')
      }
      if (organization.status !== 'ACTIVE') {
        throw new ApiError(409, 'Select active organizations for the teacher.')
      }
    }
    const [user] = await User.create([{
      ...values, ...protectUsername(login), ...protectMobile(number), passwordHash, role: 'TEACHER',
    }], { session })
    await Membership.insertMany(organizationIds.map((organizationId) => ({ organizationId, userId: user._id })), { session })
    return user
  })
  res.status(201).json(new ApiResponse('Teacher created', teacher))
})

router.get('/', async (req, res) => {
  const { search, organizationId, membershipStatus, ...page } = parse(listQuery, req.query)
  const filter = { role: 'TEACHER' }
  if (search) {
    const term = literalSearch(search)
    const login = search.toLowerCase()
    const storedUsername = accountUsername(login)
    filter.$or = [{ name: term }, { username: { $regex: term, $not: /^p1:/ } }]
    if (storedUsername !== login) filter.$or.push({ username: storedUsername })
  }
  if (organizationId) {
    filter._id = { $in: await Membership.distinct('userId', { organizationId, ...(membershipStatus && { status: membershipStatus }) }) }
  }
  const results = await paginate(User, filter, page)
  const memberships = await Membership.find({ userId: { $in: results.items.map(({ _id }) => _id) } })
    .populate('organizationId', 'name organizationCode status teacherAccountId primarySubject').lean()
  const byUser = groupBy(memberships, ({ userId }) => String(userId))
  results.items = results.items.map((teacher) => ({
    ...publicUserPhones(teacher), memberships: byUser.get(String(teacher._id)) ?? [],
  }))
  res.json(new ApiResponse('Teachers retrieved', results))
})

router.patch('/:id/memberships/:organizationId', async (req, res) => {
  const id = parse(objectId, req.params.id)
  const organizationId = parse(objectId, req.params.organizationId)
  const { status } = parse(z.strictObject({ status: z.enum(statuses) }), req.body)
  const membership = await transaction(async (session) => {
    const organization = await lockOrganization(organizationId, session)
    const teacher = await lockTeacher(id, session)
    const managed = await Organization.exists({ teacherAccountId: id }).session(session)
    if (organization.teacherAccountId || managed) {
      throw new ApiError(409, 'The dedicated organization login has a fixed membership.')
    }
    const filter = { userId: id, organizationId }
    if (status === 'ACTIVE' && (organization.status !== 'ACTIVE' || teacher.status !== 'ACTIVE')) {
      throw new ApiError(409, 'The organization and teacher must both be active.')
    }
    if (status === 'INACTIVE' && await Batch.exists({ organizationId, teacherId: id, status: 'ACTIVE' }).session(session)) {
      throw new ApiError(409, 'Reassign or deactivate the teacher’s active batches first.')
    }
    const updated = await Membership.findOneAndUpdate(filter, { $set: { status } }, {
      upsert: status === 'ACTIVE', returnDocument: 'after', session,
    })
    if (!updated) throw new ApiError(404, 'Membership not found.')
    return updated
  })
  res.json(new ApiResponse('Teacher membership updated', membership))
})

export default router
