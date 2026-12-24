import HomeworkSubmission from '../models/HomeworkSubmission.js'
import PracticeProgress from '../models/PracticeProgress.js'

export async function studentWeakAreas(organizationId, studentId) {
  const scope = { organizationId, studentId }
  const [submissions, progress] = await Promise.all([
    HomeworkSubmission.find(scope).select('homeworkId gradePercent result.score result.total result.pendingGrading')
      .populate({ path: 'homeworkId', match: { organizationId, deletedAt: null }, select: 'type title chapter topic' }).lean(),
    PracticeProgress.find(scope).select('source scores').lean(),
  ])
  return summarizeAreas(submissions, progress)
}

const keyFor = ({ chapter, topic, title }) => JSON.stringify(
  [chapter, topic, !chapter && !topic ? title : ''].map(value => (value || '').trim().toLowerCase().replace(/\s+/g, ' ')),
)

export function weeklyScores(questions, result) {
  const groups = new Map()
  for (const [index, question] of questions.entries()) {
    const { chapter, topic, title } = question.area
    const key = keyFor(question.area)
    if (!groups.has(key)) groups.set(key, { chapter, topic, title, score: 0, total: 0 })
    const group = groups.get(key)
    group.score += result.review[index].earned
    group.total++
  }
  return [...groups.values()]
}

export function summarizeAreas(submissions, progress) {
  const areas = new Map()
  let ungraded = 0
  function add(area, source, score, total) {
    const key = keyFor(area)
    if (!areas.has(key)) areas.set(key, {
      chapter: area.chapter, topic: area.topic, title: area.title, sources: {}, sum: 0, count: 0,
    })
    const group = areas.get(key)
    group.sum += score / total
    group.count++
    const stats = group.sources[source] ??= { count: 0, sum: 0 }
    stats.count++
    stats.sum += score / total
  }
  for (const { homeworkId: task, result, gradePercent } of submissions) {
    if (!task) continue
    if (task.type === 'file' && Number.isFinite(gradePercent)) add(task, 'assignment', gradePercent, 100)
    else if (result?.total > 0 && !result.pendingGrading) {
      add(task, task.type === 'class-test' ? 'test' : 'assignment', result.score, result.total)
    } else ungraded++
  }
  for (const { source, scores } of progress) {
    for (const score of scores) if (score.total > 0) add(score, source, score.score, score.total)
  }
  const threshold = 70
  const items = [...areas.values()].map(({ sum, ...area }) => {
    const percent = Math.round(sum * 100 / area.count)
    const sources = Object.entries(area.sources).map(([source, stats]) => ({
      source, count: stats.count, percent: Math.round(stats.sum * 100 / stats.count),
    }))
    const name = area.topic || area.chapter || area.title
    const suggestion = percent < 50
      ? `Review the basics of ${name}. Work through two examples, then retry the questions you missed.`
      : percent < threshold
        ? `Practice five questions on ${name}. Aim for at least four correct and check each mistake.`
        : `Try a short review of ${name} next week to keep it fresh.`
    return { ...area, sources, percent, suggestion }
  }).sort((a, b) => a.percent - b.percent || b.count - a.count)
  return { items, threshold, ungraded }
}
