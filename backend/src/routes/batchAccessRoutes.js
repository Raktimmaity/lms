import { lessonPractice } from './lessonPractice.js'
import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import Batch from '../models/Batch.js'
import PrivateRoomParticipant from '../models/PrivateRoomParticipant.js'
import LessonPlan, { studentLessonSummary } from '../models/LessonPlan.js'
import Organization from '../models/Organization.js'
import Student from '../models/Student.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { academicClassLabel, batchCategoryFilter, classKey } from '../utils/batchAccess.js'
import { sendHomeworkFile } from '../utils/homeworkStorage.js'
import { lockOrganization, lockWorkspace, transaction } from '../utils/management.js'
import { findPrivateRoom, invitationDetails, invitationIsOpen, newRoomPasscode, roomInvitationSlug, verifyRoomPasscode } from '../utils/privateRooms.js'
import { objectId, parse } from '../utils/validation.js'

const actionSchema = z.strictObject({ action: z.enum(['regenerate', 'reset-passcode', 'open', 'close', 'pause', 'activate']) })

export function batchAccessRoutes(workspace = false) {
  const router = Router()

  router.get('/access-options', async (req, res) => {
    const organizationId = workspace ? req.organizationId : parse(objectId, req.query.organizationId)
    const [batches, students] = await Promise.all([
      Batch.find({ organizationId, status: 'ACTIVE', ...batchCategoryFilter('regular') })
        .select('name className').sort({ name: 1 }).lean(),
      Student.find({ organizationId, status: 'ACTIVE', userId: { $ne: null } })
        .select('name').sort({ name: 1 }).lean(),
    ])
    const classes = [...new Map(batches.map((batch) => {
      const name = academicClassLabel(batch)
      return [classKey(name), { _id: name, name }]
    })).values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    res.json(new ApiResponse('Batch access options retrieved', { classes, batches, students }))
  })

  function roomFilter(req) {
    return { _id: parse(objectId, req.params.id), ...(workspace && { organizationId: req.organizationId }) }
  }

  router.get('/:id/invitation', async (req, res) => {
    res.set('Cache-Control', 'no-store')
    res.json(new ApiResponse('Room invitation retrieved', invitationDetails(await findPrivateRoom(roomFilter(req)))))
  })

  router.patch('/:id/invitation', async (req, res) => {
    const { action } = parse(actionSchema, req.body)
    const filter = roomFilter(req)
    const invitation = await transaction(async (session) => {
      const batch = await findPrivateRoom(filter, session)
      if (workspace) await lockWorkspace(req.organizationId, req.user._id, session)
      else {
        const organization = await lockOrganization(batch.organizationId, session)
        if (organization.status !== 'ACTIVE' && ['activate', 'open'].includes(action)) {
          throw new ApiError(409, 'Activate the organization before opening the room.')
        }
      }
      const room = batch.privateRoom
      if (action === 'regenerate') {
        room.invitationSlug = roomInvitationSlug()
        room.invitationVersion++
      }
      if (action === 'reset-passcode') {
        room.set(newRoomPasscode(invitationDetails(batch).passcode))
        room.invitationVersion++
      }
      if (action === 'activate' && room.enrollmentStatus !== 'OPEN') {
        throw new ApiError(409, 'Open enrollment before activating this room.')
      }
      if (action === 'open' && room.enrollmentStatus !== 'OPEN') {
        room.enrollmentStatus = 'OPEN'
        batch.status = 'ACTIVE'
      }
      if (action === 'close') {
        room.enrollmentStatus = 'CLOSED'
        batch.status = 'INACTIVE'
      }
      if (action === 'pause' || action === 'activate') batch.status = action === 'pause' ? 'INACTIVE' : 'ACTIVE'
      await batch.save({ session })
      return invitationDetails(batch)
    })
    res.set('Cache-Control', 'no-store')
    res.json(new ApiResponse('Room invitation updated', invitation))
  })
  return router
}

async function openInvitation(slug, { verifyPasscode = false, branding = false } = {}) {
  if (!/^[A-Za-z0-9_-]{24}$/.test(slug)) throw new ApiError(404, 'Room invitation unavailable.')
  const [batch] = await Batch.aggregate([
    { $match: { batchType: 'private', 'privateRoom.invitationSlug': slug } },
    { $limit: 1 },
    { $lookup: {
      from: Organization.collection.name,
      localField: 'organizationId',
      foreignField: '_id',
      pipeline: [{ $match: { status: 'ACTIVE' } }, { $project: branding
        ? { _id: 0, name: 1, logo: { $ifNull: ['$uploadedLogo', '$logo'] } }
        : { _id: 1 } }],
      as: 'activeOrganization',
    } },
    { $match: { 'activeOrganization.0': { $exists: true } } },
    { $project: {
      name: 1,
      status: 1,
      organizationId: 1,
      ...(branding && { organization: { $first: '$activeOrganization' } }),
      'privateRoom.invitationVersion': 1,
      'privateRoom.schoolName': 1,
      'privateRoom.enrollmentStatus': 1,
      'privateRoom.enrollmentExpiresAt': 1,
      'privateRoom.roomExpiresAt': 1,
      ...(verifyPasscode && { 'privateRoom.passcodeHash': 1 }),
    } },
  ])
  if (!invitationIsOpen(batch)) {
    throw new ApiError(404, 'Room invitation unavailable.')
  }
  return batch
}

const passcodeAttempts = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, _res, next) => next(new ApiError(429, 'Too many attempts. Try again later.')),
})
const passcodeSchema = z.strictObject({ passcode: z.string().regex(/^[0-9]{4}$/) })

export function roomEntryRoutes(env) {
  const router = Router()
  const cookieName = 'lms_room_guest'
  const browserCookie = 'lms_room_browser'
  const cookieOptions = { httpOnly: true, secure: env.NODE_ENV === 'production', sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax' }
  const lifetimeSeconds = 3600
  const issuer = 'lms-room-invitations'

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store')
    next()
  })

  router.get('/:slug', async (req, res) => {
    const batch = await openInvitation(req.params.slug, { branding: true })
    res.json(new ApiResponse('Room invitation retrieved', {
      organization: batch.organization,
      status: 'passcode_required', roomName: batch.name, schoolName: batch.privateRoom.schoolName,
    }))
  })

  router.post('/:slug/verify', passcodeAttempts, async (req, res) => {
    const { passcode } = parse(passcodeSchema, req.body)
    const { slug } = req.params
    const batch = await openInvitation(slug, { verifyPasscode: true })
    if (!verifyRoomPasscode(passcode, batch.privateRoom.passcodeHash)) {
      throw new ApiError(403, 'Incorrect room passcode.')
    }
    const remembered = req.cookies[browserCookie]
    const browserId = typeof remembered === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(remembered) ? remembered : randomUUID()
    const participant = { organizationId: batch.organizationId, batchId: batch._id, browserId }
    try {
      await PrivateRoomParticipant.updateOne(participant, { $setOnInsert: participant }, { upsert: true })
    } catch (error) {
      if (error.code !== 11000) throw error
    }
    if (browserId !== remembered) {
      res.cookie(browserCookie, browserId, { ...cookieOptions, path: req.baseUrl, maxAge: 365 * 24 * 3600 * 1000 })
    }

    const grant = jwt.sign({ version: batch.privateRoom.invitationVersion ?? 1 }, env.JWT_SECRET, {
      algorithm: 'HS256', issuer, audience: slug, subject: String(batch._id), expiresIn: lifetimeSeconds,
    })
    res.cookie(cookieName, grant, {
      ...cookieOptions, path: `${req.baseUrl}/${slug}`, maxAge: lifetimeSeconds * 1000,
    })
    res.json(new ApiResponse('Room passcode verified', { status: 'verified', expiresInMs: lifetimeSeconds * 1000 }))
  })

  async function requireGuest(req, _res, next) {
    const { slug } = req.params
    let grant
    try {
      grant = jwt.verify(req.cookies[cookieName], env.JWT_SECRET, { issuer, audience: slug, algorithms: ['HS256'] })
    } catch {
      throw new ApiError(401, 'Enter the room passcode again to continue.')
    }
    const batch = await openInvitation(slug)
    if (grant.sub !== String(batch._id) || grant.version !== (batch.privateRoom.invitationVersion ?? 1)) {
      throw new ApiError(401, 'Enter the room passcode again to continue.')
    }
    req.guestRoom = { organizationId: batch.organizationId, batchId: batch._id }
    next()
  }

  router.get('/:slug/lessons', requireGuest, async (req, res) => {
    const plans = await LessonPlan.find(req.guestRoom)
      .select('date startTime title chapter topic discussion completedAt materials videos questions._id')
      .sort({ date: -1, startTime: 1 }).lean()
    res.json(new ApiResponse('Room lessons retrieved', plans.map(studentLessonSummary)))
  })

  const practice = lessonPractice((req, fields) => LessonPlan.findOne({
    ...req.guestRoom, _id: parse(objectId, req.params.id),
  }).select(fields))
  router.get('/:slug/lessons/:id/practice', requireGuest, practice.get)
  router.post('/:slug/lessons/:id/practice', requireGuest, practice.submit)

  router.get('/:slug/lessons/:id/materials/:fileId', requireGuest, async (req, res) => {
    const id = parse(objectId, req.params.id)
    const fileId = parse(objectId, req.params.fileId)
    const plan = await LessonPlan.findOne({ ...req.guestRoom, _id: id }).select('materials')
    const file = plan?.materials.id(fileId)
    if (!file) throw new ApiError(404, 'Study material not found.')
    await sendHomeworkFile(res, file, { lesson: true, previewText: req.query.preview === 'text' })
  })
  return router
}
