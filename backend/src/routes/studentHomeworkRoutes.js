import { Router } from 'express'
import { z } from 'zod'
import Homework from '../models/Homework.js'
import { homeworkFileDetails } from '../models/HomeworkFile.js'
import HomeworkSubmission from '../models/HomeworkSubmission.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { discardHomeworkFile, readHomeworkFile, sendHomeworkFile, storeHomeworkFile, validateHomeworkFile } from '../utils/homeworkStorage.js'
import { lockOrganization, transaction } from '../utils/management.js'
import { gradePractice, practiceQuestions, practiceSubmission } from '../utils/practice.js'
import { studentWorkspace } from '../utils/studentWorkspace.js'
import { objectId, parse } from '../utils/validation.js'

const router = Router()

async function assignmentAccess(req, id, session) {
  const { student, organizationId, classes } = await studentWorkspace(req.user._id, session, req.loginOrganization._id)
  const homework = await Homework.findOne({
    _id: id, organizationId, deletedAt: null, batchId: { $in: classes.map(({ _id }) => _id) },
  }).session(session ?? null)
  if (!homework) throw new ApiError(404, 'Homework not found.')
  return { homework, organizationId, studentId: student._id }
}

function submissionFilter({ homework, organizationId, studentId }) {
  return { organizationId, studentId, homeworkId: homework._id }
}

const practiceAttempt = practiceSubmission.extend({ autoSubmitted: z.boolean().default(false) })

async function practiceAccess(req, id, session) {
  const scope = await assignmentAccess(req, id, session)
  if (scope.homework.type !== 'practice' || !scope.homework.questions?.length) {
    throw new ApiError(404, 'Practice homework not found.')
  }
  return scope
}

function practiceResult({ result, autoSubmitted }) {
  return { ...result.toObject(), autoSubmitted: Boolean(autoSubmitted) }
}

router.get('/:id/practice', async (req, res) => {
  const id = parse(objectId, req.params.id)
  const scope = await practiceAccess(req, id)
  const submission = await HomeworkSubmission.findOne(submissionFilter(scope))
  res.set('Cache-Control', 'private, no-store').json(new ApiResponse('Practice homework retrieved', {
    title: scope.homework.title,
    revision: id,
    questions: practiceQuestions(scope.homework.questions),
    result: submission?.result ? practiceResult(submission) : null,
  }))
})

router.post('/:id/practice', async (req, res) => {
  const id = parse(objectId, req.params.id)
  const { revision, answers, autoSubmitted } = parse(practiceAttempt, req.body)
  if (revision !== id) throw new ApiError(409, 'Reopen this homework to continue.')
  const { organizationId } = await practiceAccess(req, id)
  const submission = await transaction(async (session) => {
    await lockOrganization(organizationId, session)
    const scope = await practiceAccess(req, id, session)
    const filter = submissionFilter(scope)
    const existing = await HomeworkSubmission.findOne(filter).session(session)
    if (existing) return existing
    const result = gradePractice(scope.homework.questions, answers)
    const [saved] = await HomeworkSubmission.create([{ ...filter, result, autoSubmitted }], { session })
    return saved
  })
  res.set('Cache-Control', 'private, no-store').json(new ApiResponse('Practice homework submitted', practiceResult(submission)))
})

router.get('/:id/attachments/:attachmentId', async (req, res) => {
  const { homework } = await assignmentAccess(req, parse(objectId, req.params.id))
  const file = homework.attachments.id(parse(objectId, req.params.attachmentId))
  if (!file) throw new ApiError(404, 'Attachment not found.')
  await sendHomeworkFile(res, file)
})

router.get('/:id/submission/file', async (req, res) => {
  const scope = await assignmentAccess(req, parse(objectId, req.params.id))
  const submission = await HomeworkSubmission.findOne(submissionFilter(scope))
  if (!submission?.file) throw new ApiError(404, 'Submission file not found.')
  await sendHomeworkFile(res, submission.file)
})

router.post('/:id/submission', readHomeworkFile, async (req, res) => {
  const id = parse(objectId, req.params.id)
  const scope = await assignmentAccess(req, id)
  if (scope.homework.type === 'practice') throw new ApiError(400, 'Submit your answers for this practice homework.')
  const filters = submissionFilter(scope)
  if (await HomeworkSubmission.exists(filters)) throw new ApiError(409, 'You have already submitted this homework.')
  const file = await storeHomeworkFile(validateHomeworkFile(req))
  let submission
  try {
    submission = await transaction(async (session) => {
      await lockOrganization(scope.organizationId, session)
      const current = await assignmentAccess(req, id, session)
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
