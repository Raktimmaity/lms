import User from './User.js'
import Organization from './Organization.js'
import OrganizationMembership from './OrganizationMembership.js'
import Batch from './Batch.js'
import Student from './Student.js'
import Enrollment from './Enrollment.js'
import FeePayment from './FeePayment.js'
import StudyResource from './StudyResource.js'

export async function initializeModels() {
  await Promise.all([User, Organization, OrganizationMembership, Batch, Student, Enrollment, FeePayment, StudyResource].map((Model) => Model.init()))
}
