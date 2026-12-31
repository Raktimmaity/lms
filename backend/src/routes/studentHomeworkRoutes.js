import { Router } from 'express'
import { z } from 'zod'
import Homework, { homeworkForBatches } from '../models/Homework.js'
import { homeworkFileDetails } from '../models/HomeworkFile.js'
import HomeworkSubmission from '../models/HomeworkSubmission.js'
import ClassTestEntry from '../models/ClassTestEntry.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { attemptEnd, attemptResultAt, checkTestEntry, closedTestResult, gradeClassTest, testSubmission } from '../utils/classTest.js'
import { discardHomeworkFile, readHomeworkFile, sendHomeworkFile, storeHomeworkFile, validateHomeworkFile } from '../utils/homeworkStorage.js'
import { lockOrganization, transaction } from '../utils/management.js'
import { gradePractice, practiceQuestions, practiceSubmission } from '../utils/practice.js'
import { studentWorkspace } from '../utils/studentWorkspace.js'
import { objectId, parse } from '../utils/validation.js'

const router = Router()

async function assignmentAccess(req, id, session, options) {
  const { student, organization, organizationId, classes } = await studentWorkspace(req.user._id, session, req.loginOrganization._id, options)
  const homework = await Homework.findOne({
    _id: id, organizationId, deletedAt: null, ...homeworkForBatches(classes.map(({ _id }) => _id)),
  }).session(session ?? null)
  if (!homework) throw new ApiError(404, 'Homework not found.')
  return { homework, organizationId, studentId: student._id, organization }
}

function submissionFilter({ homework, organizationId, studentId }) {
  return { organizationId, studentId, homeworkId: homework._id }
}

const practiceAttempt = practiceSubmission.extend({ autoSubmitted: z.boolean().default(false) })
async function practiceAccess(req, id, session) {
  const scope = await assignmentAccess(req, id, session, { includeUploadedLogo: req.method === 'GET' })
  if (!['practice', 'class-test'].includes(scope.homework.type) || !scope.homework.questions?.length) {
    throw new ApiError(404, 'Practice homework not found.')
  }
  return scope
}

function practiceResult({ result, autoSubmitted }, homework) {
  const { review, ...summary } = result.toObject()
  return {
    ...summary,
    questionCount: review.length,
    ...(homework.type !== 'class-test' && { review }),
    autoSubmitted: Boolean(autoSubmitted),
  }
}

async function openPractice(req, res) {
  const id = parse(objectId, req.params.id)
  const scope = await practiceAccess(req, id)
  const { homework } = scope
  const submission = await HomeworkSubmission.findOne(submissionFilter(scope))
  const timed = homework.type === 'class-test'
  const organization = timed && req.method === 'GET' ? {
    name: scope.organization.name, logo: scope.organization.uploadedLogo || scope.organization.logo,
  } : undefined
  const now = Date.now()
  let revision = id
  let result = submission?.result ? practiceResult(submission, homework) : null
  let endsAt = null
  if (timed && !submission) {
    const filter = submissionFilter(scope)
    const entry = await ClassTestEntry.findOne(filter).lean()
    const attemptKey = req.method === 'POST' ? parse(objectId, req.body?.attemptKey) : null
    if (entry && now > attemptResultAt(homework, entry)) {
      result = closedTestResult(homework, true)
    } else if (entry && now >= attemptEnd(homework, entry)) {
      throw new ApiError(409, 'Your time has ended. Refresh in a few seconds to see your result.')
    } else if (!attemptKey) {
      checkTestEntry(homework, now, entry, attemptKey)
      return res.set('Cache-Control', 'private, no-store').json(new ApiResponse('Class test access', {
        title: homework.title, organization, needsStart: true, started: Boolean(entry), studentId: scope.studentId,
        instructions: homework.instructions, questionCount: homework.questions.length,
        totalMarks: homework.questions.reduce((sum, question) => sum + question.points, 0),
        durationMinutes: homework.durationMinutes,
        endsAt: entry ? attemptEnd(homework, entry) : now + homework.durationMinutes * 60_000,
      }))
    } else {
      checkTestEntry(homework, now, entry, attemptKey)
      // The unique entry is shared across devices. Retain it to distinguish attendance after the deadline.
      const claimed = await ClassTestEntry.findOneAndUpdate(filter, {
        $setOnInsert: { attemptKey, startedAt: new Date(now) }, $unset: { expiresAt: 1 },
      }, { upsert: true, returnDocument: 'after' }).lean().catch((error) => {
        if (error.code !== 11000) throw error
        return ClassTestEntry.findOne(filter).lean()
      })
      checkTestEntry(homework, now, claimed, attemptKey)
      revision = attemptKey
      endsAt = attemptEnd(homework, claimed)
    }
  }
  res.set('Cache-Control', 'private, no-store').json(new ApiResponse('Practice homework retrieved', {
    title: homework.title,
    organization,
    revision,
    questions: timed && result ? [] : timed ? homework.questions.map(({ _id, type, prompt, options, points, sectionTitle, sectionInstructions }) => ({
      _id, type, prompt, points, sectionTitle, sectionInstructions, options: type === 'boolean' ? ['True', 'False'] : options,
    })) : practiceQuestions(homework.questions),
    ...(timed && { endsAt, serverNow: now, instructions: homework.instructions }),
    result,
  }))
}

router.get('/:id/practice', openPractice)
router.post('/:id/practice/start', openPractice)

router.post('/:id/practice', async (req, res) => {
  const id = parse(objectId, req.params.id)
  const receivedAt = Date.now()
  const { homework, organizationId } = await practiceAccess(req, id)
  const timed = homework.type === 'class-test'
  const { revision, answers, autoSubmitted } = parse(timed ? testSubmission : practiceAttempt, req.body)
  if (!timed && revision !== id) throw new ApiError(409, 'Reopen this homework to continue.')
  const submission = await transaction(async (session) => {
    await lockOrganization(organizationId, session)
    const scope = await practiceAccess(req, id, session)
    const filter = submissionFilter(scope)
    const existing = await HomeworkSubmission.findOne(filter).session(session)
    if (existing) return existing
    let endsAt = null
    if (timed) {
      const entry = await ClassTestEntry.findOne({ ...filter, attemptKey: revision }).session(session).lean()
      if (!entry) throw new ApiError(409, 'Submit this test from the original attempt.')
      endsAt = attemptEnd(scope.homework, entry)
      if (receivedAt < scope.homework.startsAt.getTime() || receivedAt > attemptResultAt(scope.homework, entry)
        || (receivedAt >= endsAt && !autoSubmitted)) {
        throw new ApiError(409, 'Your time for this class test has ended.')
      }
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
