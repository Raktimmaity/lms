import Batch from '../models/Batch.js'
import PrivateRoomParticipant from '../models/PrivateRoomParticipant.js'
import ClassType from '../models/ClassType.js'
import ClassScheduleChange from '../models/ClassScheduleChange.js'
import DeviceSession from '../models/DeviceSession.js'
import Enrollment from '../models/Enrollment.js'
import FeePayment from '../models/FeePayment.js'
import Homework from '../models/Homework.js'
import HomeworkSubmission from '../models/HomeworkSubmission.js'
import LessonPlan from '../models/LessonPlan.js'
import LessonDoubt from '../models/LessonDoubt.js'
import Organization from '../models/Organization.js'
import OrganizationFileCleanup from '../models/OrganizationFileCleanup.js'
import Membership from '../models/OrganizationMembership.js'
import Student from '../models/Student.js'
import StudentNotification from '../models/StudentNotification.js'
import StudentPushSubscription from '../models/StudentPushSubscription.js'
import StudyResource from '../models/StudyResource.js'
import SupportTicket from '../models/SupportTicket.js'
import User from '../models/User.js'
import ApiError from './ApiError.js'
import { lockOrganization, transaction } from './management.js'

const organizationRecords = [HomeworkSubmission, Homework, LessonPlan, LessonDoubt, StudyResource, SupportTicket, StudentNotification, StudentPushSubscription, FeePayment, Enrollment, Student, ClassType, ClassScheduleChange, PrivateRoomParticipant, Batch, Membership, DeviceSession]

export async function deleteOrganization(id, confirmation) {
  return transaction(async (session) => {
    const organization = await lockOrganization(id, session)
    if (confirmation !== organization.organizationCode) {
      throw new ApiError(400, 'Enter the organization code to confirm permanent deletion.')
    }
    const scope = { organizationId: organization._id }
    const otherOrganizations = { organizationId: { $ne: organization._id } }
    const teacherIds = await Membership.distinct('userId', scope).session(session)
    if (organization.teacherAccountId) teacherIds.push(organization.teacherAccountId)
    const studentIds = await Student.distinct('userId', { ...scope, userId: { $ne: null } }).session(session)

    // Serialize account deletion with membership changes and batch assignments.
    await User.updateMany({ _id: { $in: teacherIds }, role: 'TEACHER' },
      { $inc: { scheduleRevision: 1 } }, { session, timestamps: false })
    const otherMembers = await Membership.distinct('userId', { ...otherOrganizations, userId: { $in: teacherIds } }).session(session)
    const otherTeachers = await Batch.distinct('teacherId', { ...otherOrganizations, teacherId: { $in: teacherIds } }).session(session)
    const otherOwners = await Organization.distinct('teacherAccountId', {
      _id: { $ne: organization._id }, teacherAccountId: { $in: teacherIds },
    }).session(session)
    const sharedTeachers = new Set([...otherMembers, ...otherTeachers, ...otherOwners].map(String))

    const plans = await LessonPlan.find(scope).select('materials.publicId').session(session).lean()
    const homework = await Homework.find(scope).select('attachments.publicId').session(session).lean()
    const submissions = await HomeworkSubmission.find(scope).select('file.publicId').session(session).lean()
    const files = [
      ...plans.flatMap(({ materials }) => (materials ?? []).map(({ publicId }) => ({ publicId, lesson: true }))),
      ...homework.flatMap(({ attachments }) => (attachments ?? []).map(({ publicId }) => ({ publicId, lesson: false }))),
      ...submissions.map(({ file }) => ({ publicId: file?.publicId, lesson: false })),
    ].filter(({ publicId }) => publicId)
    if (files.length) await OrganizationFileCleanup.insertMany(files, { session })

    for (const model of organizationRecords) await model.deleteMany(scope).session(session)
    await User.deleteMany({ $or: [
      { role: 'STUDENT', _id: { $in: studentIds } },
      { role: 'TEACHER', _id: { $in: teacherIds.filter((teacherId) => !sharedTeachers.has(String(teacherId))) } },
    ] }).session(session)
    await Organization.deleteOne({ _id: organization._id }).session(session)
  })
}
