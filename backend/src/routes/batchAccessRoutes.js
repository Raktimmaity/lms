import { Router } from 'express'
import { z } from 'zod'
import Batch from '../models/Batch.js'
import Organization from '../models/Organization.js'
import Student from '../models/Student.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { academicClassLabel, batchCategoryFilter, classKey } from '../utils/batchAccess.js'
import { lockOrganization, lockWorkspace, transaction } from '../utils/management.js'
import { findPrivateRoom, invitationDetails, invitationIsOpen, newRoomPasscode, roomInvitationSlug } from '../utils/privateRooms.js'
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

export const roomEntryRoutes = Router()
roomEntryRoutes.get('/:slug', async (req, res) => {
  res.set('Cache-Control', 'no-store')
  const { slug } = req.params
  if (!/^[A-Za-z0-9_-]{24}$/.test(slug)) throw new ApiError(404, 'Room invitation unavailable.')
  const batch = await Batch.findOne({ batchType: 'private', 'privateRoom.invitationSlug': slug })
    .select('status organizationId privateRoom.enrollmentStatus privateRoom.enrollmentExpiresAt privateRoom.roomExpiresAt')
  if (!invitationIsOpen(batch) || !(await Organization.exists({ _id: batch.organizationId, status: 'ACTIVE' }))) {
    throw new ApiError(404, 'Room invitation unavailable.')
  }
  res.json(new ApiResponse('School eligibility verification is pending.', { status: 'verification_required' }))
})
