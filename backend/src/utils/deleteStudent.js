import Batch from '../models/Batch.js'
import DeviceSession from '../models/DeviceSession.js'
import Enrollment from '../models/Enrollment.js'
import FeePayment from '../models/FeePayment.js'
import HomeworkSubmission from '../models/HomeworkSubmission.js'
import LessonDoubt from '../models/LessonDoubt.js'
import OrganizationFileCleanup from '../models/OrganizationFileCleanup.js'
import Student from '../models/Student.js'
import StudentNotification from '../models/StudentNotification.js'
import StudentPushSubscription from '../models/StudentPushSubscription.js'
import User from '../models/User.js'
import ApiError from './ApiError.js'
import { lockWorkspace, transaction } from './management.js'

export function deleteStudent(workspaceId, teacherId, studentId) {
  return transaction(async (session) => {
    const organizationId = await lockWorkspace(workspaceId, teacherId, session)
    const student = await Student.findOne({ organizationId, _id: studentId }).select('userId').session(session).lean()
    if (!student) throw new ApiError(404, 'Student not found.')

    const scope = { organizationId, studentId: student._id }
    const enrollmentIds = await Enrollment.distinct('_id', scope).session(session)
    const files = await HomeworkSubmission.distinct('file.publicId', scope).session(session)
    if (files.length) {
      await OrganizationFileCleanup.insertMany(files.map((publicId) => ({ publicId, lesson: false })), { session })
    }
    await FeePayment.deleteMany({ organizationId, enrollmentId: { $in: enrollmentIds } }).session(session)
    for (const model of [Enrollment, HomeworkSubmission, LessonDoubt, StudentNotification, StudentPushSubscription]) {
      await model.deleteMany(scope).session(session)
    }
    await Batch.updateMany({ organizationId, 'accessPolicy.allowedStudentIds': student._id },
      { $pull: { 'accessPolicy.allowedStudentIds': student._id } }, { session })
    if (student.userId) {
      const account = await User.deleteOne({ _id: student.userId, role: 'STUDENT' }).session(session)
      if (account.deletedCount) await DeviceSession.deleteMany({ userId: student.userId }).session(session)
    }
    await Student.deleteOne({ organizationId, _id: student._id }).session(session)
  })
}
