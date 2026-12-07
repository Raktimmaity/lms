import { useState } from 'react'
import { useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Field } from '../../components/admin/fields.jsx'
import { useSaveForm, weekdays } from '../../components/admin/forms.js'
import { Action, Panel, Resource } from '../../components/admin/ui.jsx'
import LessonSummary from '../../components/common/LessonSummary.jsx'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { useCatalog, useResource } from '../../hooks/useResource.js'

const dateLabel = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
})

function scheduledTimes(batch, date) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return batch.schedule.filter(({ weekday }) => weekday === weekdays[(day + 6) % 7])
}

function PlanForm({ sessions, path, plan, onSaved, onCancel }) {
  const slotsOn = (date) => sessions.filter((slot) => slot.date === date)
  const schema = z.object({
    date: z.iso.date('Choose a class date.'),
    startTime: z.string(),
    title: z.string().trim().min(1, 'Enter the lesson title.').max(120),
    chapter: z.string().trim().min(1, 'Enter the chapter.').max(120),
    topic: z.string().trim().min(1, 'Enter the topic.').max(120),
    discussion: z.string().trim().min(1, 'Enter what you will discuss.').max(4000),
  }).superRefine(({ date, startTime }, context) => {
    if (plan) return
    const slots = slotsOn(date)
    if (!slots.length) context.addIssue({ code: 'custom', path: ['date'], message: 'Choose an upcoming class date.' })
    if (slots.length > 1 && !slots.some((slot) => slot.startTime === startTime)) {
      context.addIssue({ code: 'custom', path: ['startTime'], message: 'Choose a scheduled time.' })
    }
  })

  const { register, control, setValue, submit, formState: { errors, isSubmitting } } = useSaveForm({
    path, method: plan ? 'put' : 'post', schema, message: 'Lesson plan saved.', onSaved,
    defaults: {
      date: plan?.date ?? '', startTime: plan?.startTime ?? '', title: plan?.title ?? '',
      chapter: plan?.chapter ?? '', topic: plan?.topic ?? '', discussion: plan?.discussion ?? '',
    },
    payload: (values) => {
      const slots = slotsOn(values.date)
      return { ...values, startTime: slots.length === 1 ? slots[0].startTime : values.startTime }
    },
  })
  const date = useWatch({ control, name: 'date' })
  const slots = slotsOn(date)
  const dateOptions = [
    { value: '', label: 'Select an upcoming date' },
    ...[...new Set(sessions.map((slot) => slot.date))].map((value) => ({
      value, label: dateLabel.format(new Date(`${value}T00:00:00Z`)),
    })),
  ]
  const dateField = register('date', { onChange: () => setValue('startTime', '') })

  return <form noValidate onSubmit={submit} className="space-y-3 rounded-xl border border-violet-100 bg-white p-3">
    {plan
      ? <Field label="Class date" type="date" {...dateField} readOnly error={errors.date?.message} />
      : <Field label="Class date" {...dateField} options={dateOptions} error={errors.date?.message} />}
    {slots.length > 1 && !plan && <Field label="Scheduled time" {...register('startTime')} options={[
      { value: '', label: 'Select a time' },
      ...slots.map((slot) => ({ value: slot.startTime, label: `${slot.startTime}–${slot.endTime}` })),
    ]} error={errors.startTime?.message} />}
    {plan && <p className="text-xs text-secondary">Scheduled time {plan.startTime}–{plan.endTime}</p>}
    {!plan && slots.length === 1 && <p className="text-xs text-secondary">Scheduled time {slots[0].startTime}–{slots[0].endTime}</p>}
    <Field label="Lesson title" {...register('title')} error={errors.title?.message} />
    <div className="grid gap-3 min-[390px]:grid-cols-2">
      <Field label="Chapter" {...register('chapter')} error={errors.chapter?.message} />
      <Field label="Topic" {...register('topic')} error={errors.topic?.message} />
    </div>
    <Field label="What will be discussed?" multiline rows={3} {...register('discussion')} error={errors.discussion?.message} />
    {errors.root && <p className="text-sm text-red-700" role="alert">{errors.root.message}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-32"><PrimaryButton type="submit" loading={isSubmitting} loadingLabel="Saving…">Save lesson plan</PrimaryButton></div>
      <Action quiet onClick={onCancel}>Cancel</Action>
    </div>
  </form>
}

export default function ClassLessonPlans({ batch, workspacePath, onChanged, startAdding = false }) {
  const path = `${workspacePath}/batches/${batch._id}/lesson-plans`
  const plans = useResource(`${path}?includeSlots=true`)
  const [editing, setEditing] = useState(startAdding ? {} : null)
  const active = batch.status === 'ACTIVE'
  const sessions = plans.data?.availableSessions ?? []
  const canAdd = active && sessions.length > 0

  return <section className="mt-3 space-y-2 border-t border-violet-100 pt-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-bold">Lesson plans</h3>
      {canAdd && !editing && <Action quiet onClick={() => setEditing({})}>Add lesson plan</Action>}
    </div>
    <Resource resource={plans}>
      {editing && (editing._id || canAdd) && <PlanForm key={editing._id ?? 'new'} sessions={sessions} path={path}
        plan={editing._id ? editing : null} onCancel={() => setEditing(null)} onSaved={() => {
          setEditing(null)
          plans.retry()
          onChanged()
        }} />}
      {active && !canAdd && <p className="text-xs text-secondary">No unplanned sessions in the next 12 weeks.</p>}
      {plans.data?.plans.length ? <ul className="space-y-2">
        {plans.data.plans.map((plan) => <li className="rounded-xl bg-violet-50 px-3 py-2" key={plan._id}>
          <LessonSummary plan={plan} />
          {active && (!editing || (!editing._id && !canAdd)) && scheduledTimes(batch, plan.date).some(({ startTime }) => startTime === plan.startTime) &&
            <button type="button" className="min-h-11 text-xs font-semibold text-primary-dark hover:underline" onClick={() => setEditing(plan)}>Edit plan</button>}
        </li>)}
      </ul> : <p className="text-xs text-secondary">No lesson plans for this class yet.</p>}
    </Resource>
  </section>
}

export function LessonPlansMenu({ path, onChanged }) {
  const classes = useCatalog(`${path}/class-options`)
  const [selection, setSelection] = useState('')
  const batch = classes.data?.find(({ _id }) => _id === selection)
  const options = [
    { value: '', label: 'Select a class' },
    ...(classes.data ?? []).map(({ _id, name, batchCode }) => ({ value: _id, label: `${name} (${batchCode})` })),
  ]

  return <section aria-labelledby="lesson-plans-menu-title" className="space-y-3">
    <h1 id="lesson-plans-menu-title" className="px-1 text-xl font-bold">Lesson Plans</h1>
    <Resource resource={classes}>
      {classes.data?.length ? <Panel>
        <Field id="lesson-class" label="Class" value={selection} options={options} onChange={(event) => setSelection(event.target.value)} />
        {batch && <ClassLessonPlans key={batch._id} batch={batch} workspacePath={path} onChanged={onChanged} startAdding />}
      </Panel> : <Panel><p className="text-sm text-secondary">Create an active class before adding a lesson plan.</p></Panel>}
    </Resource>
  </section>
}
