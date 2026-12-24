import test from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import router from '../src/routes/studentHomeworkRoutes.js'

test('class test preview returns instructions and cutoff before claiming the single attempt', async t => {
  const id = '123456789012345678901234'
  const startsAt = new Date(Date.now() - 60_000)
  const homework = {
    _id: id, title: 'English', instructions: 'Choose one answer.', type: 'class-test',
    startsAt, durationMinutes: 60,
    questions: [{ _id: 'q1', type: 'boolean', prompt: 'True?', correctOption: 1, points: 2 }],
  }
  let entry = null
  t.mock.method(mongoose.Query.prototype, 'exec', async function () {
    switch (this.model.modelName) {
      case 'Student': return { _id: 'student', organizationId: 'org' }
      case 'Organization': return { _id: 'org', name: 'Example School', uploadedLogo: 'school.png', logo: 'old.png' }
      case 'Enrollment': return [{ batchId: 'batch' }]
      case 'Batch': return [{ _id: 'batch', organizationId: 'org', status: 'ACTIVE' }]
      case 'Homework': return homework
      case 'HomeworkSubmission': return null
      case 'ClassTestEntry':
        if (this.op === 'findOneAndUpdate') entry ??= this.getUpdate().$setOnInsert
        return entry
      default: throw new Error('Unexpected model ' + this.model.modelName)
    }
  })
  function call(attemptKey) {
    return new Promise((resolve, reject) => {
      const req = {
        method: attemptKey ? 'POST' : 'GET', url: '/' + id + '/practice' + (attemptKey ? '/start' : ''),
        user: { _id: 'user' }, loginOrganization: { _id: 'org' }, body: { attemptKey },
      }
      router.handle(req, { set() { return this }, json(response) { resolve(response.data) } }, reject)
    })
  }
  const preview = await call()
  assert.deepEqual(preview.organization, { name: 'Example School', logo: 'school.png' })
  assert.equal(preview.entryEndsAt, startsAt.getTime() + 30 * 60_000)
  assert.equal(preview.instructions, homework.instructions)
  assert.equal(preview.totalMarks, 2)
  assert.equal(preview.questions, undefined)
  assert.equal(entry, null)
  const paper = await call('a'.repeat(24))
  assert.equal(paper.questions[0].prompt, 'True?')
  assert.equal(paper.questions[0].correctOption, undefined)
  assert.equal((await call()).started, true)
  await assert.rejects(call('b'.repeat(24)), /already started/)

  homework.startsAt = new Date(Date.now() - 61 * 60_000)
  const missedSubmission = await call()
  assert.equal(missedSubmission.result.absent, false)
  assert.equal(missedSubmission.result.autoSubmitted, true)
  assert.equal(missedSubmission.result.answersNotReceived, true)
  assert.deepEqual(missedSubmission.questions, [])

  entry = null
  const absent = await call()
  assert.equal(absent.result.absent, true)
  assert.equal(absent.result.score, 0)
  assert.equal(absent.result.total, 2)
  assert.deepEqual((await call('c'.repeat(24))).questions, [])
  assert.equal(entry, null)
})
