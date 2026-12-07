import User from './User.js'
import Organization from './Organization.js'
import OrganizationMembership from './OrganizationMembership.js'
import Batch from './Batch.js'

export async function initializeModels() {
  await Promise.all([User, Organization, OrganizationMembership, Batch].map((Model) => Model.init()))
}
