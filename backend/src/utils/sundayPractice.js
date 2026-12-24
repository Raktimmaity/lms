import { createHash } from 'node:crypto'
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
