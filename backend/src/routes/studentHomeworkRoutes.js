import { Router } from 'express'
import { z } from 'zod'
import Homework, { homeworkForBatches } from '../models/Homework.js'
import { homeworkFileDetails } from '../models/HomeworkFile.js'
import HomeworkSubmission from '../models/HomeworkSubmission.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { gradeClassTest, testEnd, testSubmission } from '../utils/classTest.js'
import { discardHomeworkFile, readHomeworkFile, sendHomeworkFile, storeHomeworkFile, validateHomeworkFile } from '../utils/homeworkStorage.js'
import { lockOrganization, transaction } from '../utils/management.js'
import { gradePractice, practiceQuestions, practiceSubmission } from '../utils/practice.js'
import { studentWorkspace } from '../utils/studentWorkspace.js'
import { objectId, parse } from '../utils/validation.js'

const router = Router()

async function assignmentAccess(req, id, session) {
  const { student, organizationId, classes } = await studentWorkspace(req.user._id, session, req.loginOrganization._id)
  const homework = await Homework.findOne({
    _id: id, organizationId, deletedAt: null, ...homeworkForBatches(classes.map(({ _id }) => _id)),
  }).session(session ?? null)
  if (!homework) throw new ApiError(404, 'Homework not found.')
  return { homework, organizationId, studentId: student._id }
}

function submissionFilter({ homework, organizationId, studentId }) {
  return { organizationId, studentId, homeworkId: homework._id }
}

const practiceAttempt = practiceSubmission.extend({ autoSubmitted: z.boolean().default(false) })
const timerSubmissionGraceMs = 5000

async function practiceAccess(req, id, session) {
  const scope = await assignmentAccess(req, id, session)
  if (!['practice', 'class-test'].includes(scope.homework.type) || !scope.homework.questions?.length) {
    throw new ApiError(404, 'Practice homework not found.')
  }
  return scope
}

function practiceResult({ result, autoSubmitted }, homework) {
  const { review, ...summary } = result.toObject()
  return {
    ...summary,
    ...(homework.type !== 'class-test' && { review }),
    autoSubmitted: Boolean(autoSubmitted),
  }
}

router.get('/:id/practice', async (req, res) => {
  const id = parse(objectId, req.params.id)
  const scope = await practiceAccess(req, id)
  const { homework } = scope
  const submission = await HomeworkSubmission.findOne(submissionFilter(scope))
  const timed = homework.type === 'class-test'
  const now = Date.now()
  if (timed && !submission) {
    if (now < homework.startsAt.getTime()) throw new ApiError(409, 'This class test has not opened yet.')
    if (now >= testEnd(homework)) throw new ApiError(409, 'This class test has ended.')
  }
  res.set('Cache-Control', 'private, no-store').json(new ApiResponse('Practice homework retrieved', {
    title: homework.title,
    revision: id,
    questions: timed ? homework.questions.map(({ _id, type, prompt, options, points, sectionTitle, sectionInstructions }) => ({
      _id, type, prompt, points, sectionTitle, sectionInstructions, options: type === 'boolean' ? ['True', 'False'] : options,
    })) : practiceQuestions(homework.questions),
    ...(timed && { endsAt: testEnd(homework), serverNow: now, instructions: homework.instructions }),
    result: submission?.result ? practiceResult(submission, homework) : null,
  }))
})

router.post('/:id/practice', async (req, res) => {
  const id = parse(objectId, req.params.id)
  const receivedAt = Date.now()
  const { homework, organizationId } = await practiceAccess(req, id)
  const timed = homework.type === 'class-test'
  const { revision, answers, autoSubmitted } = parse(timed ? testSubmission : practiceAttempt, req.body)
  if (revision !== id) throw new ApiError(409, 'Reopen this homework to continue.')
  const submission = await transaction(async (session) => {
    await lockOrganization(organizationId, session)
    const scope = await practiceAccess(req, id, session)
    const filter = submissionFilter(scope)
    const existing = await HomeworkSubmission.findOne(filter).session(session)
    if (existing) return existing
    const endsAt = timed ? testEnd(scope.homework) : null
    if (timed && (receivedAt < scope.homework.startsAt.getTime() || receivedAt > endsAt + timerSubmissionGraceMs
      || (receivedAt >= endsAt && !autoSubmitted))) {
      throw new ApiError(409, 'This class test is outside its scheduled window.')
    }
    const result = timed ? gradeClassTest(scope.homework.questions, answers) : gradePractice(scope.homework.questions, answers)
    const [saved] = await HomeworkSubmission.create([{
      ...filter, result, autoSubmitted: autoSubmitted || (timed && receivedAt >= endsAt),
    }], { session })
    return saved
  })
  res.set('Cache-Control', 'private, no-store').json(new ApiResponse('Test submitted', practiceResult(submission, homework)))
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
  if (scope.homework.type !== 'file') throw new ApiError(400, 'Submit your answers for this test.')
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
