import { createHash } from 'node:crypto'
import Homework, { homeworkForBatches } from '../models/Homework.js'
import HomeworkSubmission from '../models/HomeworkSubmission.js'
import LessonPlan from '../models/LessonPlan.js'
import { testEnd } from './classTest.js'

export function sundayDate(now) {
  const local = new Date(now + 330 * 60_000)
  return local.getUTCDay() === 0 ? local.toISOString().slice(0, 10) : null
}

const digest = value => createHash('sha256').update(value).digest('hex')

export function sundayPaper({ now, studentId, lessons, assignments }) {
  const date = sundayDate(now)
  if (!date) return null
  const pools = [[], []]
  for (const source of [...lessons, ...assignments]) {
    const test = source.type === 'class-test'
    if (test && !(testEnd(source) <= now)) continue
    let instructions
    for (const q of source.questions) {
      if (q.sectionTitle) instructions = q.sectionInstructions
      if (!['mcq', 'multiple', 'boolean', 'fill'].includes(q.type)) continue
      const rank = digest(`${date}:${studentId}:${q._id}`)
      const area = { chapter: source.chapter, topic: source.topic, title: source.title }
      pools[Number(test)].push({ q, instructions, rank, area })
    }
  }
  // Alternate sources so a large class test cannot crowd out lesson practice.
  for (const pool of pools) pool.sort((a, b) => a.rank.localeCompare(b.rank))
  const seen = new Set()
  const questions = []
  while (questions.length < 5 && pools.some(pool => pool.length)) {
    for (const pool of pools) {
      if (!pool.length || questions.length === 5) continue
      const { q, instructions, area } = pool.pop()
      const key = q.prompt.trim().replace(/\s+/g, ' ').toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      questions.push({
        ...q, area, points: 1, prompt: instructions ? instructions + '\n\n' + q.prompt : q.prompt,
        options: q.type === 'boolean' ? ['True', 'False'] : q.options,
      })
    }
  }
  if (questions.length < 3) return null
  const revision = digest(JSON.stringify([date, studentId, questions])).slice(0, 24)
  return { revision, questions }
}

export async function loadSundayPaper({ now = Date.now(), student, classes, organizationId }, date = sundayDate(now)) {
  if (!date) return null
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
  return paper
    ? { ...paper, scope: { organizationId, studentId: student._id, source: 'weekly', setKey: date } }
    : null
}
