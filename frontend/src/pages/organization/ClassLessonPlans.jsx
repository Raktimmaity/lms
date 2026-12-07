import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, EllipsisVertical, Pencil } from 'lucide-react'
import { useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Field } from '../../components/admin/fields.jsx'
import { useSaveForm, weekdays } from '../../components/admin/forms.js'
import { Action, Panel, Resource } from '../../components/admin/ui.jsx'
import LessonSummary from '../../components/common/LessonSummary.jsx'
import { formatTime } from '../../components/common/formatTime.js'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { useCatalog, useResource } from '../../hooks/useResource.js'

const dateLabel = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
})

function LessonDayBadge({ date }) {
  const parts = Object.fromEntries(dateLabel.formatToParts(new Date(`${date}T00:00:00Z`))
    .map(({ type, value }) => [type, value]))
  return <time dateTime={date} aria-label={dateLabel.format(new Date(`${date}T00:00:00Z`))}
    className="relative z-1 w-14 shrink-0 overflow-hidden rounded-xl border border-border bg-white text-center shadow-sm">
    <span aria-hidden="true" className="block bg-primary px-1 py-1 text-xs leading-none font-bold text-white uppercase">{parts.month}</span>
    <span aria-hidden="true" className="block px-0.5 py-1">
      <span className="block text-xl leading-none font-bold text-heading">{parts.day}</span>
      <span className="mt-0.5 block whitespace-nowrap text-[0.625rem] leading-none text-secondary">{parts.weekday.slice(0, 3)}, {parts.year}</span>
    </span>
  </time>
}

function scheduledTimes(batch, date) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return batch.schedule.filter(({ weekday }) => weekday === weekdays[(day + 6) % 7])
}

function LessonPlanActions({ plan, onEdit }) {
  return <details className="relative shrink-0" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
  }} onKeyDown={(event) => {
    if (event.key === 'Escape' && event.currentTarget.open) {
      event.currentTarget.open = false
      event.currentTarget.querySelector('summary').focus()
    }
  }}>
    <summary aria-label={`Actions for ${plan.title}`}
      className="org-icon-button list-none focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
      <EllipsisVertical size={20} aria-hidden="true" />
    </summary>
    <div className="absolute top-full right-0 z-10 w-36 rounded-xl border border-border bg-white p-1 shadow-lg">
      <button type="button" className="org-menu-action w-full text-left" onClick={onEdit}>
        <Pencil size={16} aria-hidden="true" /> Edit plan
      </button>
    </div>
  </details>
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
      return { ...values, startTime: !plan && slots.length === 1 ? slots[0].startTime : values.startTime }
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
      ...slots.map((slot) => ({ value: slot.startTime, label: `${formatTime(slot.startTime)} – ${formatTime(slot.endTime)}` })),
    ]} error={errors.startTime?.message} />}
    {plan && <p className="text-xs text-secondary">Scheduled time {formatTime(plan.startTime)} – {formatTime(plan.endTime)}</p>}
    {!plan && slots.length === 1 && <p className="text-xs text-secondary">Scheduled time {formatTime(slots[0].startTime)} – {formatTime(slots[0].endTime)}</p>}
    <Field label="Lesson title" {...register('title')} error={errors.title?.message} />
    <div className="grid gap-3 min-[390px]:grid-cols-2">
      <Field label="Chapter" {...register('chapter')} error={errors.chapter?.message} />
      <Field label="Topic" {...register('topic')} error={errors.topic?.message} />
    </div>
    <Field label="What will be discussed?" multiline rows={3} {...register('discussion')} error={errors.discussion?.message} />
    {errors.root && <p className="text-sm text-red-700" role="alert">{errors.root.message}</p>}
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-32"><PrimaryButton type="submit" loading={isSubmitting} loadingLabel="Saving…">Save lesson plan</PrimaryButton></div>
      {!plan && <Action quiet onClick={onCancel}>Cancel</Action>}
    </div>
  </form>
}

function LessonPlanDialog({ path, plan, sessions, onBack, onSaved }) {
  const dialog = useRef(null)
  const backButton = useRef(null)
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
    backButton.current.focus()
  }, [])

  const title = plan ? 'Edit Lesson Plan' : 'Add New Lesson Plan'
  const close = () => dialog.current.close()

  return <dialog ref={dialog} onClose={onBack} aria-label={title}
    className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-background text-heading">
    <header className="sticky top-0 z-10 border-b border-border bg-white pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex max-w-lg items-center gap-2 px-3 py-2">
        <button ref={backButton} type="button" aria-label="Back to lesson plans"
          className="org-icon-button org-back-button" onClick={close}>
          <ArrowLeft size={23} aria-hidden="true" />
        </button>
        <h2 className="text-lg font-bold">{title}</h2>
      </div>
    </header>
    <div className="mx-auto max-w-lg px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <PlanForm path={path} plan={plan} sessions={sessions} onCancel={close} onSaved={onSaved} />
    </div>
  </dialog>
}

export default function ClassLessonPlans({ batch, workspacePath, onChanged, startAdding = false, showDiscussion = true }) {
  const path = `${workspacePath}/batches/${batch._id}/lesson-plans`
  const plans = useResource(`${path}?includeSlots=true`)
  const [editing, setEditing] = useState(startAdding ? {} : null)
  const active = batch.status === 'ACTIVE'
  const sessions = plans.data?.availableSessions ?? []
  const canAdd = active && sessions.length > 0
  const hasPlans = Boolean(plans.data?.plans.length)
  const plansByDate = new Map()
  for (const plan of plans.data?.plans ?? []) {
    if (!plansByDate.has(plan.date)) plansByDate.set(plan.date, [])
    plansByDate.get(plan.date).push(plan)
  }
  const scheduledDates = [...plansByDate.keys()].sort()
  const adding = editing && !editing._id && canAdd

  function finishEditing() {
    setEditing(null)
    plans.retry()
    onChanged()
  }

  return <section className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-bold">Lesson plans</h3>
      {active && (canAdd || hasPlans) && !editing && <Action quiet disabled={!canAdd} onClick={() => setEditing({ inDialog: true })}>
        {hasPlans ? 'Add another lesson plan' : 'Add lesson plan'}
      </Action>}
    </div>
    <Resource resource={plans}>
      {adding && !editing.inDialog && <PlanForm sessions={sessions} path={path}
        onCancel={() => setEditing(null)} onSaved={finishEditing} />}
      {active && !canAdd && <p className="text-xs text-secondary">No unplanned sessions in the next 12 weeks.</p>}
      {plansByDate.size ? <ul className="space-y-3">
        {scheduledDates.map((date) => <li key={date}
          className="relative flex items-center before:absolute before:-top-3 before:bottom-1/2 before:left-7 before:w-px before:bg-violet-300 first:before:hidden after:absolute after:top-1/2 after:bottom-0 after:left-7 after:w-px after:bg-violet-300 last:after:hidden">
          <LessonDayBadge date={date} />
          <span aria-hidden="true" className="w-2 shrink-0 border-t border-violet-300" />
          <ul className="min-w-0 flex-1 divide-y divide-violet-100 rounded-xl border border-violet-100">
            {plansByDate.get(date).slice().sort((a, b) => a.startTime.localeCompare(b.startTime)).map((plan) => (
              <li className="px-3 py-2.5" key={plan._id}>
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1"><LessonSummary plan={plan} showDate={false} showDiscussion={showDiscussion} collapseDiscussion /></div>
                  {active && !adding && scheduledTimes(batch, plan.date).some(({ startTime }) => startTime === plan.startTime) &&
                    <LessonPlanActions plan={plan} onEdit={() => setEditing(plan)} />}
                </div>
              </li>
            ))}
          </ul>
        </li>)}
      </ul> : <p className="text-xs text-secondary">No lesson plans for this class yet.</p>}
    </Resource>
    {(active && editing?._id || adding && editing.inDialog) && <LessonPlanDialog path={path}
      plan={editing._id ? editing : undefined} sessions={sessions} onBack={() => setEditing(null)} onSaved={finishEditing} />}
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
