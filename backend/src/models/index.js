import User from './User.js'
import DeviceSession from './DeviceSession.js'
import Organization from './Organization.js'
import OrganizationMembership from './OrganizationMembership.js'
import Batch from './Batch.js'
import PrivateRoomParticipant from './PrivateRoomParticipant.js'
import Student from './Student.js'
import StudentNotification from './StudentNotification.js'
import StudentPushSubscription from './StudentPushSubscription.js'
import Enrollment from './Enrollment.js'
import FeePayment from './FeePayment.js'
import StudyResource from './StudyResource.js'
import LessonPlan from './LessonPlan.js'
import LessonDoubt from './LessonDoubt.js'
import Homework from './Homework.js'
import HomeworkSubmission from './HomeworkSubmission.js'
import ClassTestEntry from './ClassTestEntry.js'
import LessonPracticeAttempt from './LessonPracticeAttempt.js'
import ClassScheduleChange from './ClassScheduleChange.js'
import SupportTicket from './SupportTicket.js'
import Announcement from './Announcement.js'
import ClassType from './ClassType.js'
import OrganizationFileCleanup from './OrganizationFileCleanup.js'

export async function initializeModels() {
  await Promise.all([User, DeviceSession, Organization, OrganizationMembership, Batch, PrivateRoomParticipant, Student, StudentNotification, StudentPushSubscription, Enrollment, FeePayment, StudyResource, LessonPlan, LessonDoubt, Homework, HomeworkSubmission, ClassTestEntry, LessonPracticeAttempt, ClassScheduleChange, ClassType, SupportTicket, Announcement, OrganizationFileCleanup].map((Model) => Model.init()))
  await ClassTestEntry.updateMany({ expiresAt: { $exists: true } }, { $unset: { expiresAt: 1 } })
}
