import Batch, { weekdays } from '../models/Batch.js'
import ClassTestEntry from '../models/ClassTestEntry.js'
import ClassScheduleChange from '../models/ClassScheduleChange.js'
import Homework from '../models/Homework.js'
import HomeworkSubmission from '../models/HomeworkSubmission.js'
import LessonPlan from '../models/LessonPlan.js'
import Organization from '../models/Organization.js'
import PracticeProgress from '../models/PracticeProgress.js'
import Student from '../models/Student.js'
import StudentNotification from '../models/StudentNotification.js'
import { batchAccessFields, classStudentIds, classStudents } from './batchAccess.js'
import { testEntryEnd } from './classTest.js'
import { classChanges, scheduledOccurrences } from './classSchedule.js'
import { scanFeeReminders } from './feeReminders.js'
import { lessonClock, scheduledSlot } from './lessonSchedule.js'
import { recordStudentNotification } from './studentNotifications.js'
import { studentWorkspace } from './studentWorkspace.js'
import { loadSundayPaper, sundayDate } from './sundayPractice.js'

const minute = 60_000
const hour = 60 * minute
const day = 24 * hour
const localTime = (date, time = '00:00') => Date.parse(`${date}T${time}:00+05:30`)

async function assignmentRecipients(item, opening) {
  const { organizationId } = item
  const scope = { organizationId, homeworkId: item._id }
  const [groups, submitted, entered] = await Promise.all([
    Promise.all((item.testBatchIds?.length ? item.testBatchIds : [item.batchId])
      .map((batchId) => classStudentIds(organizationId, batchId))),
    HomeworkSubmission.distinct('studentId', scope),
    opening ? ClassTestEntry.distinct('studentId', scope) : [],
  ])
  const done = new Set([...submitted, ...entered].map(String))
  return [...new Map(groups.flat().map((id) => [String(id), id])).values()].filter((id) => !done.has(String(id)))
}

async function assignmentReminders(now, today, organizationIds) {
  const tomorrow = lessonClock(new Date(now + day)).date
  const items = Homework.find({
    organizationId: { $in: organizationIds },
    deletedAt: null,
    $or: [
      { type: 'class-test', startsAt: { $gt: new Date(now - 30 * minute), $lte: new Date(now + hour) } },
      { type: { $ne: 'class-test' }, dueDate: { $gte: today, $lte: tomorrow }, createdAt: { $lte: new Date(now - 30 * minute) } },
    ],
  }).select('organizationId batchId testBatchIds type title startsAt durationMinutes dueDate').lean().cursor()
  for await (const item of items) {
    const isTest = item.type === 'class-test'
    const start = item.startsAt?.getTime()
    const opening = isTest && now >= start
    const deadline = isTest ? (opening ? testEntryEnd(item) : start) : localTime(item.dueDate) + day
    const remaining = deadline - now
    if (!(remaining > 0 && remaining <= day)) continue
    const phase = isTest ? (opening ? 'open' : 'upcoming') : remaining <= 3 * hour ? 'final' : 'due'
    const assignment = item.type === 'practice' ? 'Practice assignment' : 'Homework'
    const title = isTest
      ? opening ? 'Class test is open' : 'Class test starts within an hour'
      : `${assignment} due within ${phase === 'final' ? 3 : 24} hours`
    await recordStudentNotification({
      organizationId: item.organizationId,
      studentIds: await assignmentRecipients(item, opening),
      ...(!isTest && { batchId: item.batchId }),
      reminderKey: `assignment/${item._id}/${isTest ? start : item.dueDate}/${phase}`,
      reminderEndsAt: new Date(deadline - (phase === 'due' ? 3 * hour : 0)),
      title, detail: item.title, view: isTest ? 'home' : 'homework',
    })
  }
}

async function classReminders(now, organizationIds) {
  for (const date of new Set([lessonClock(new Date(now)).date, lessonClock(new Date(now + 30 * minute)).date])) {
    const weekday = weekdays[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7]
    const changes = await ClassScheduleChange.find({
      organizationId: { $in: organizationIds }, $or: [{ date }, { 'replacement.date': date }],
    }).lean()
    const moved = changes.filter(({ replacement }) => replacement?.date === date).map(({ batchId }) => batchId)
    const batches = Batch.find({ organizationId: { $in: organizationIds }, status: 'ACTIVE', $or: [
      { 'schedule.weekday': weekday }, { _id: { $in: moved } },
    ] })
      .select(batchAccessFields).lean().cursor()
    for await (const batch of batches) {
      const { _id: batchId, organizationId } = batch
      for (const slot of scheduledOccurrences(batch, date, changes)) {
        const starts = localTime(date, slot.startTime)
        if (!(starts > now && starts <= now + 30 * minute)) continue
        const plan = await LessonPlan.findOne({ organizationId, batchId, date, startTime: slot.startTime })
          .select('title completedAt').lean()
        if (plan?.completedAt) continue
        const students = await classStudents(batch)
        await recordStudentNotification({
          organizationId, batchId, studentIds: students.map(({ _id }) => _id),
          reminderKey: `class/${batchId}/${date}/${slot.startTime}`, reminderEndsAt: new Date(starts),
          title: 'Class starts within 30 minutes',
          detail: plan?.title ? `${batch.name} · ${plan.title} · ${slot.startTime} IST` : `${batch.name} · ${slot.startTime} IST`,
          view: 'classes',
        })
      }
    }
  }
}

async function weeklyReminders(now) {
  const date = sundayDate(now)
  if (!date || now < localTime(date, '08:00')) return
  const evening = now >= localTime(date, '18:00')
  const reminderKey = `weekly/${date}/${evening ? 'final' : 'open'}`
  const organizations = Organization.find({ status: 'ACTIVE' }).select('_id').lean().cursor()
  for await (const { _id: organizationId } of organizations) {
    const [completed, notified] = await Promise.all([
      PracticeProgress.distinct('studentId', { organizationId, source: 'weekly', setKey: date }),
      StudentNotification.distinct('studentId', { organizationId, reminderKey }),
    ])
    const students = Student.find({
      organizationId, status: 'ACTIVE', userId: { $ne: null }, _id: { $nin: [...completed, ...notified] },
    }).select('userId').lean().cursor()
    for await (const { userId } of students) {
      if (Date.now() >= localTime(date) + day) return
      let workspace
      try {
        workspace = await studentWorkspace(userId, null, organizationId)
      } catch (error) {
        if (error.status === 403) continue
        throw error
      }
      if (!(await loadSundayPaper({ ...workspace, now }))) continue
      if (await PracticeProgress.exists({ organizationId, studentId: workspace.student._id, source: 'weekly', setKey: date })) continue
      await recordStudentNotification({
        organizationId, studentId: workspace.student._id, reminderKey,
        reminderEndsAt: new Date(evening ? localTime(date) + day : localTime(date, '18:00')),
        title: evening ? 'Sunday practice closes tonight' : 'Sunday practice is open',
        detail: 'Complete this week’s practice before midnight India time.', view: 'home',
      })
    }
  }
}

export async function canSendReminder(notification, classes) {
  const { organizationId, studentId, reminderKey } = notification
  const [kind, target, occurrence, phase] = reminderKey.split('/')
  if (kind === 'weekly') {
    return classes.length > 0 && !(await PracticeProgress.exists({
      organizationId, studentId, source: 'weekly', setKey: target,
    }))
  }
  if (kind === 'class') {
    const batch = classes.find(({ _id }) => String(_id) === target)
    if (!batch) return false
    const changes = await classChanges(organizationId, [batch._id], occurrence, occurrence)
    return Boolean(scheduledSlot(batch, occurrence, phase, changes)) && !(await LessonPlan.exists({
      organizationId, batchId: target, date: occurrence, startTime: phase, completedAt: { $ne: null },
    }))
  }
  const scope = { organizationId, studentId, homeworkId: target }
  const [assignment, submitted, entered] = await Promise.all([
    Homework.findOne({ organizationId, _id: target, deletedAt: null })
      .select('batchId testBatchIds type startsAt dueDate').lean(),
    HomeworkSubmission.exists(scope),
    phase === 'open' ? ClassTestEntry.exists(scope) : null,
  ])
  if (!assignment || submitted || entered) return false
  const version = assignment.type === 'class-test' ? String(assignment.startsAt?.getTime()) : assignment.dueDate
  const eligible = assignment.testBatchIds?.length ? assignment.testBatchIds : [assignment.batchId]
  return version === occurrence && classes.some(({ _id }) => eligible.some((id) => _id.equals(id)))
}

export function startStudentReminders() {
  let running
  let weekly
  let fees
  let weeklyCheckedAt = -Infinity
  let feesCheckedAt = -Infinity
  function report(error) {
    console.warn('Student reminder scan failed.', error?.name)
  }
  function poll() {
    const now = Date.now()
    if (!fees && now - feesCheckedAt >= hour) {
      feesCheckedAt = now
      fees = scanFeeReminders(now).catch(report).finally(() => { fees = null })
    }
    if (!weekly && sundayDate(now) && now - weeklyCheckedAt >= 5 * minute) {
      weeklyCheckedAt = now
      weekly = weeklyReminders(now).catch(report).finally(() => { weekly = null })
    }
    if (running) return
    running = Organization.distinct('_id', { status: 'ACTIVE' }).then((organizationIds) => Promise.allSettled([
      classReminders(now, organizationIds),
      assignmentReminders(now, lessonClock(new Date(now)).date, organizationIds),
    ])).then((results) => {
      for (const result of results) {
        if (result.status === 'rejected') report(result.reason)
      }
    }).catch(report).finally(() => { running = null })
  }
  poll()
  const timer = setInterval(poll, minute).unref()
  return async () => {
    clearInterval(timer)
    await Promise.all([running, weekly, fees])
  }
}
