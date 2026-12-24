import ApiError from '../utils/ApiError.js'
import ApiResponse from '../utils/ApiResponse.js'
import { gradePractice, practiceQuestions, practiceSubmission } from '../utils/practice.js'
import { parse } from '../utils/validation.js'

export function lessonPractice(findLesson, recordResult) {
  async function findPractice(req) {
    const plan = await findLesson(req, 'title chapter topic questions updatedAt')
    if (!plan?.questions?.length) throw new ApiError(404, 'Practice exam not found.')
    return { plan, revision: plan.updatedAt?.toISOString() ?? '' }
  }

  async function get(req, res) {
    const { plan, revision } = await findPractice(req)
    res.set('Cache-Control', 'private, no-store').json(new ApiResponse('Practice exam retrieved', {
      title: plan.title,
      revision,
      questions: practiceQuestions(plan.questions),
    }))
  }

  async function submit(req, res) {
    const { revision, answers } = parse(practiceSubmission, req.body)
    const practice = await findPractice(req)
    if (revision !== practice.revision) {
      throw new ApiError(409, 'This practice exam changed. Reopen it to get the latest questions.')
    }
    const result = gradePractice(practice.plan.questions, answers)
    await recordResult?.(req, practice.plan, result)
    res.set('Cache-Control', 'private, no-store').json(new ApiResponse('Practice exam graded', result))
  }

  return { get, submit }
}
