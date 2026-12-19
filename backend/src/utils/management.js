import { randomBytes } from 'node:crypto'
import mongoose from 'mongoose'
import Organization from '../models/Organization.js'
import Membership from '../models/OrganizationMembership.js'
import User from '../models/User.js'
import ApiError from './ApiError.js'

export const transaction = (work) => mongoose.connection.transaction(work)
export const code = (prefix) => `${prefix}-${randomBytes(8).toString('hex').toUpperCase()}`

export async function lockOrganization(id, session) {
  const organization = await Organization.findByIdAndUpdate(id, { $inc: { scheduleRevision: 1 } }, {
    session, timestamps: false, returnDocument: 'after',
  })
  if (!organization) throw new ApiError(404, 'Organization not found.')
  return organization
}

export async function lockWorkspaceOrganization(organizationId, userId, session) {
  const organization = await lockOrganization(organizationId, session)
  const membership = await Membership.exists({ organizationId, userId, status: 'ACTIVE' }).session(session)
  if (organization.status !== 'ACTIVE' || !membership ||
    (organization.teacherAccountId && !organization.teacherAccountId.equals(userId))) {
    throw new ApiError(403, 'This organization is unavailable to your account.')
  }
  return organization
}

export async function lockWorkspace(organizationId, userId, session) {
  const organization = await lockWorkspaceOrganization(organizationId, userId, session)
  return organization._id
}

export async function lockTeacher(id, session) {
  const teacher = await User.findOneAndUpdate({ _id: id, role: 'TEACHER' }, {
    $inc: { scheduleRevision: 1 },
  }, { session, timestamps: false })
  if (!teacher) throw new ApiError(404, 'Teacher not found.')
  return teacher
}
