import { Router } from 'express'
import PracticeProgress from '../models/PracticeProgress.js'
import { weeklyScores } from '../utils/weakAreas.js'
import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { gradeClassTest, testSubmission } from '../utils/classTest.js'
import { practiceQuestions } from '../utils/practice.js'
import { studentWorkspace } from '../utils/studentWorkspace.js'
import { loadSundayPaper, sundayDate } from '../utils/sundayPractice.js'
import { parse } from '../utils/validation.js'

const router = Router()

async function loadPaper(req) {
  const now = Date.now()
  const date = sundayDate(now)
  if (!date) return null
  const workspace = await studentWorkspace(req.user._id, null, req.loginOrganization._id)
  const paper = await loadSundayPaper({ ...workspace, now })
  return sundayDate(Date.now()) === date ? paper : null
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
