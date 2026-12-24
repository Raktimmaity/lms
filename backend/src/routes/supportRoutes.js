import { Router } from 'express'
import { z } from 'zod'
import SupportTicket from '../models/SupportTicket.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { objectId, paginate, paging, parse } from '../utils/validation.js'

const router = Router()
const kinds = z.enum(['bug', 'feedback', 'suggestion'])
const page = z.strictObject({
  page: paging.page, limit: paging.limit,
  tab: z.enum(['mine', 'incoming']).default('mine'),
  kind: kinds.optional(), status: z.enum(['new', 'read', 'solved']).optional(),
})
const submissionFields = {
  subject: z.string().trim().min(1).max(120).optional(),
  message: z.string().trim().min(1, 'Describe what happened or what you would change.').max(3000),
}
const submission = z.discriminatedUnion('kind', [
  z.strictObject({ ...submissionFields, kind: z.enum(['bug', 'suggestion']) }),
  z.strictObject({ ...submissionFields, kind: z.literal('feedback'), rating: z.number().int().min(1).max(5) }),
])
const statusChange = z.strictObject({ status: z.enum(['read', 'solved']) })
const ticketFields = 'organizationId reporterName reporterRole kind subject rating message status createdAt updatedAt'

function incomingScope(req) {
  if (req.user.role === 'SUPER_ADMIN') return {}
  if (req.user.role === 'TEACHER') return {
    organizationId: req.loginOrganization._id, kind: 'feedback', reporterId: { $ne: req.user._id },
  }
  throw new ApiError(403, 'Support inbox is unavailable to this account.')
}

function reporterScope(req) {
  if (req.user.role === 'SUPER_ADMIN') throw new ApiError(403, 'Use the support inbox to review submissions.')
  return { organizationId: req.loginOrganization._id, reporterId: req.user._id }
}

router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store')
  next()
})

router.get('/unread', async (req, res) => {
  const unread = req.user.role === 'STUDENT' ? 0
    : await SupportTicket.countDocuments({ ...incomingScope(req), status: 'new' })
  res.json(new ApiResponse('Support count retrieved', { unread }))
})

router.get('/', async (req, res) => {
  const { tab, kind, status, ...pagingOptions } = parse(page, req.query)
  const scope = tab === 'mine' ? reporterScope(req) : incomingScope(req)
  if (scope.kind && kind && kind !== scope.kind) throw new ApiError(403, 'Only feedback is available in the teacher inbox.')
  const result = await paginate(SupportTicket, {
    ...scope, ...(kind && { kind }), ...(status && { status }),
  }, pagingOptions, ticketFields)
  if (req.user.role === 'SUPER_ADMIN') {
    await SupportTicket.populate(result.items, { path: 'organizationId', select: 'name' })
  }
  res.json(new ApiResponse('Support submissions retrieved', result))
})

router.post('/', async (req, res) => {
  const scope = reporterScope(req)
  const fields = parse(submission, req.body)
  const created = await SupportTicket.create({
    ...scope, ...fields, reporterName: req.user.name, reporterRole: req.user.role,
  })
  res.status(201).json(new ApiResponse('Support submission sent', { _id: created._id }))
})

router.patch('/:id/status', async (req, res) => {
  const scope = { ...incomingScope(req), _id: parse(objectId, req.params.id) }
  const { status } = parse(statusChange, req.body)
  const allowed = status === 'read' ? ['new'] : ['new', 'read']
  const updated = await SupportTicket.findOneAndUpdate({
    ...scope, status: { $in: allowed },
  }, { $set: { status } }, { returnDocument: 'after', runValidators: true }).select('status').lean()
  const ticket = updated ?? await SupportTicket.findOne(scope).select('status').lean()
  if (!ticket) throw new ApiError(404, 'Support submission not found.')
  res.json(new ApiResponse('Support status updated', { _id: ticket._id, status: ticket.status }))
})

export default router
