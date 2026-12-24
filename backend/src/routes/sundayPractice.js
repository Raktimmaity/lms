import { Router } from 'express'
import Homework, { homeworkForBatches } from '../models/Homework.js'
import HomeworkSubmission from '../models/HomeworkSubmission.js'
import LessonPlan from '../models/LessonPlan.js'
import PracticeProgress from '../models/PracticeProgress.js'
import { weeklyScores } from '../utils/weakAreas.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { gradeClassTest, testSubmission } from '../utils/classTest.js'
import { practiceQuestions } from '../utils/practice.js'
import { studentWorkspace } from '../utils/studentWorkspace.js'
import { sundayDate, sundayPaper } from '../utils/sundayPractice.js'
import { parse } from '../utils/validation.js'

const router = Router()

async function loadPaper(req) {
  const now = Date.now()
  const date = sundayDate(now)
  if (!date) return null
  const { student, classes, organizationId } = await studentWorkspace(req.user._id, null, req.loginOrganization._id)
  const ids = classes.map(batch => batch._id)
  if (!ids.length) return null
  const [lessons, assignments] = await Promise.all([
    LessonPlan.find({
      organizationId, batchId: { $in: ids }, 'questions.0': { $exists: true },
      $or: [{ date: { $lt: date } }, { date, completedAt: { $ne: null } }],
    }).select('title chapter topic questions').lean(),
    HomeworkSubmission.distinct('homeworkId', { organizationId, studentId: student._id }).then(submitted =>
      Homework.find({
        organizationId, deletedAt: null, ...homeworkForBatches(ids),
        $and: [{ $or: [
          { type: 'practice', _id: { $in: submitted } },
          { type: 'class-test', startsAt: { $lt: new Date(now) } },
        ] }],
      }).select('title chapter topic type startsAt durationMinutes questions').lean()),
  ])
  const paper = sundayPaper({ now, studentId: student._id, lessons, assignments })
  return paper && sundayDate(Date.now()) === date
    ? { ...paper, scope: { organizationId, studentId: student._id, source: 'weekly', setKey: date } }
    : null
}

const unavailable = () => new ApiError(404, 'Sunday practice is not available right now.')

router.get('/', async (req, res) => {
  const paper = await loadPaper(req)
  res.set('Cache-Control', 'private, no-store')
  if (req.query.summary === '1') {
    return res.json(new ApiResponse('Sunday practice availability', { count: paper?.questions.length ?? 0 }))
  }
  if (!paper) throw unavailable()
  res.json(new ApiResponse('Sunday practice', {
    title: 'Sunday practice', sunday: true, revision: paper.revision, questions: practiceQuestions(paper.questions),
    instructions: 'One mark per question. Practice as often as you like until midnight Sunday (India time). Your class test scores will not change.',
  }))
})

router.post('/', async (req, res) => {
  const { revision, answers } = parse(testSubmission, req.body)
  const paper = await loadPaper(req)
  if (!paper) throw unavailable()
  if (paper.revision !== revision) throw new ApiError(409, 'The practice set changed. Reload to try the new questions.')
  const result = gradeClassTest(paper.questions, answers)
  await PracticeProgress.updateOne(paper.scope, { $set: { scores: weeklyScores(paper.questions, result) } }, { upsert: true })
  res.set('Cache-Control', 'private, no-store').json(new ApiResponse('Sunday practice graded', result))
})

export default router
