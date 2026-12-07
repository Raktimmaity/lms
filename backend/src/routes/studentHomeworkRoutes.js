import { Router } from 'express'
import Homework from '../models/Homework.js'
import { homeworkFileDetails } from '../models/HomeworkFile.js'
import HomeworkSubmission from '../models/HomeworkSubmission.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { discardHomeworkFile, readHomeworkFile, sendHomeworkFile, storeHomeworkFile, validateHomeworkFile } from '../utils/homeworkStorage.js'
import { lockOrganization, transaction } from '../utils/management.js'
import { studentWorkspace } from '../utils/studentWorkspace.js'
import { objectId, parse } from '../utils/validation.js'

const router = Router()

async function assignmentAccess(userId, id, session) {
  const { student, organizationId, classes } = await studentWorkspace(userId, session)
  const homework = await Homework.findOne({
    _id: id, organizationId, deletedAt: null, batchId: { $in: classes.map(({ _id }) => _id) },
  }).session(session ?? null)
  if (!homework) throw new ApiError(404, 'Homework not found.')
  return { homework, organizationId, studentId: student._id }
}

function submissionFilter({ homework, organizationId, studentId }) {
  return { organizationId, studentId, homeworkId: homework._id }
}

router.get('/:id/attachments/:attachmentId', async (req, res) => {
  const { homework } = await assignmentAccess(req.user._id, parse(objectId, req.params.id))
  const file = homework.attachments.id(parse(objectId, req.params.attachmentId))
  if (!file) throw new ApiError(404, 'Attachment not found.')
  await sendHomeworkFile(res, file)
})

router.get('/:id/submission/file', async (req, res) => {
  const scope = await assignmentAccess(req.user._id, parse(objectId, req.params.id))
  const submission = await HomeworkSubmission.findOne(submissionFilter(scope))
  if (!submission) throw new ApiError(404, 'Submission not found.')
  await sendHomeworkFile(res, submission.file)
})

router.post('/:id/submission', readHomeworkFile, async (req, res) => {
  const id = parse(objectId, req.params.id)
  const scope = await assignmentAccess(req.user._id, id)
  const filters = submissionFilter(scope)
  if (await HomeworkSubmission.exists(filters)) throw new ApiError(409, 'You have already submitted this homework.')
  const file = await storeHomeworkFile(validateHomeworkFile(req))
  let submission
  try {
    submission = await transaction(async (session) => {
      await lockOrganization(scope.organizationId, session)
      const current = await assignmentAccess(req.user._id, id, session)
      const filter = submissionFilter(current)
      if (await HomeworkSubmission.exists(filter).session(session)) {
        throw new ApiError(409, 'You have already submitted this homework.')
      }
      const [saved] = await HomeworkSubmission.create([{ ...filter, file }], { session })
      return saved
    })
  } catch (error) {
    await discardHomeworkFile(file)
    throw error
  }

  res.status(201).json(new ApiResponse('Homework submitted', {
    _id: submission._id, file: homeworkFileDetails(submission.file), createdAt: submission.createdAt,
  }))
})

export default router
