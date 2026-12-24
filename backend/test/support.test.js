import assert from 'node:assert/strict'
import test from 'node:test'
import mongoose from 'mongoose'
import SupportTicket from '../src/models/SupportTicket.js'
import router from '../src/routes/supportRoutes.js'

const organization = new mongoose.Types.ObjectId()
const otherOrganization = new mongoose.Types.ObjectId()
const student = { _id: new mongoose.Types.ObjectId(), role: 'STUDENT', name: 'Student' }
const teacher = { _id: new mongoose.Types.ObjectId(), role: 'TEACHER', name: 'Teacher' }
const admin = { _id: new mongoose.Types.ObjectId(), role: 'SUPER_ADMIN', name: 'Admin' }
const rows = [
  { _id: new mongoose.Types.ObjectId(), organizationId: organization, reporterId: student._id, kind: 'bug', status: 'new' },
  { _id: new mongoose.Types.ObjectId(), organizationId: organization, reporterId: student._id, kind: 'feedback', status: 'new' },
  { _id: new mongoose.Types.ObjectId(), organizationId: otherOrganization, reporterId: student._id, kind: 'feedback', status: 'new' },
]
const equality = (actual, expected) => String(actual) === String(expected)

function call(user, method, url, { query = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    router.handle({
      user, loginOrganization: user === admin ? undefined : { _id: organization },
      method, url, query, body,
    }, { set() { return this }, status() { return this }, json({ data }) { resolve(data) } }, reject)
  })
}

test('support inbox filters, status transitions, and reporter history follow role and organization', async (t) => {
  t.mock.method(SupportTicket, 'populate', async (tickets) => tickets)
  t.mock.method(mongoose.Query.prototype, 'exec', async function () {
    const matches = rows.filter((row) => Object.entries(this.getFilter()).every(([field, condition]) => {
      if (condition?.$in) return condition.$in.includes(row[field])
      if (condition?.$ne) return !equality(row[field], condition.$ne)
      return equality(row[field], condition)
    }))
    if (this.op === 'countDocuments') return matches.length
    if (this.op === 'find') return matches.map((row) => ({ ...row }))
    if (this.op === 'findOneAndUpdate' && matches[0]) Object.assign(matches[0], this.getUpdate().$set)
    return matches[0]
  })
  const [bug, feedback, foreign] = rows
  assert.deepEqual((await call(teacher, 'GET', '/', { query: { tab: 'incoming' } })).items.map(({ _id }) => _id), [feedback._id])
  assert.deepEqual((await call(student, 'GET', '/')).items.map(({ _id }) => _id), [bug._id, feedback._id])
  assert.deepEqual((await call(admin, 'GET', '/', { query: { tab: 'incoming', kind: 'bug' } })).items.map(({ _id }) => _id), [bug._id])
  await assert.rejects(call(student, 'GET', '/', { query: { tab: 'incoming' } }), { status: 403 })
  await assert.rejects(call(teacher, 'GET', '/', { query: { tab: 'incoming', kind: 'bug' } }), { status: 403 })
  const update = (user, ticket, status) => call(user, 'PATCH', `/${ticket._id}/status`, { body: { status } })
  await assert.rejects(update(teacher, bug, 'read'), { status: 404 })
  await assert.rejects(update(teacher, foreign, 'read'), { status: 404 })
  await assert.rejects(update(student, bug, 'solved'), { status: 403 })
  assert.equal((await update(teacher, feedback, 'read')).status, 'read')
  assert.equal((await update(admin, bug, 'solved')).status, 'solved')
  assert.equal((await update(admin, bug, 'read')).status, 'solved')
  assert.equal((await call(student, 'GET', '/')).items.find(({ kind }) => kind === 'bug').status, 'solved')
})

test('support accepts submissions without a subject and validates feedback ratings', async (t) => {
  const create = t.mock.method(SupportTicket, 'create', async (fields) => ({ ...fields, _id: 'ticket' }))
  await call(student, 'POST', '/', { body: { kind: 'feedback', message: 'The inbox is easy to use.', rating: 5 } })
  await call(teacher, 'POST', '/', { body: { kind: 'suggestion', message: 'Add exporting.' } })
  await assert.rejects(call(student, 'POST', '/', { body: { kind: 'feedback', message: 'Test', rating: 6 } }), { status: 400 })
  await assert.rejects(call(student, 'POST', '/', { body: { kind: 'feedback', message: 'Test' } }), { status: 400 })
  await assert.rejects(call(student, 'POST', '/', { body: { kind: 'bug', message: 'Test', rating: 3 } }), { status: 400 })
  assert.equal(create.mock.callCount(), 2)
  assert.equal(create.mock.calls[0].arguments[0].rating, 5)
  assert.equal(create.mock.calls[1].arguments[0].kind, 'suggestion')
})
