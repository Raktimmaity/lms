import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, CalendarDays, Check, Clock3, EllipsisVertical, MessageSquareText, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useWatch } from 'react-hook-form'
import toast from 'react-hot-toast'
import { z } from 'zod'
import { Field } from '../../components/admin/fields.jsx'
import { useSaveForm, weekdays } from '../../components/admin/forms.js'
import { Action, Pagination, Panel, Resource } from '../../components/admin/ui.jsx'
import LessonContent from '../../components/common/LessonContent.jsx'
import LessonSummary, { LessonCompletionBadge, LessonDate } from '../../components/common/LessonSummary.jsx'
import { formatTime } from '../../components/common/formatTime.js'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { useCatalog, useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'
import { HomeworkForm } from './Homework.jsx'
import LessonContentFields, { maxMaterials } from './LessonContentFields.jsx'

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

function LessonPlanActions({ plan, disabled, onEdit, onComplete, onDelete }) {
  function choose(event, action) {
    const menu = event.currentTarget.closest('details')
    menu.open = false
    menu.querySelector('summary').focus()
    action()
  }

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
    <div className="absolute top-full right-0 z-10 w-48 rounded-xl border border-border bg-white p-1 shadow-lg">
      {onEdit && <button type="button" disabled={disabled} className="org-menu-action w-full text-left disabled:opacity-60"
        onClick={(event) => choose(event, onEdit)}>
        <Pencil size={16} aria-hidden="true" /> Edit plan
      </button>}
      {!plan.completedAt && <button type="button" disabled={disabled} className="org-menu-action w-full text-left disabled:opacity-60"
        onClick={(event) => choose(event, onComplete)}>
        <Check size={16} aria-hidden="true" /> Mark as completed
      </button>}
      <button type="button" disabled={disabled} className="org-menu-action w-full text-left text-red-700! disabled:opacity-60"
        onClick={(event) => choose(event, onDelete)}>
        <Trash2 size={16} aria-hidden="true" /> Delete
      </button>
    </div>
  </details>
}

function PlanForm({ sessions, path, plan, onSaved, onCancel }) {
  const [files, setFiles] = useState([])
  const [removed, setRemoved] = useState([])
  const materials = plan?.materials ?? []
  const slotsOn = (date) => sessions.filter((slot) => slot.date === date)
  const prompt = z.string().trim().min(1, 'Enter a question.').max(500)
  const answer = z.string().trim().min(1, 'Enter an answer.').max(250)
  const schema = z.object({
    date: z.iso.date('Choose a class date.'),
    startTime: z.string(),
    title: z.string().trim().min(1, 'Enter the lesson title.').max(120),
    chapter: z.string().trim().min(1, 'Enter the chapter.').max(120),
    topic: z.string().trim().min(1, 'Enter the topic.').max(120),
    discussion: z.string().trim().min(1, 'Enter what you will discuss.').max(4000),
    videos: z.array(z.object({
      title: z.string().trim().min(1, 'Enter the video title.').max(120),
      url: z.url({ protocol: /^https$/ }).max(2048),
    })).max(10),
    questions: z.array(z.discriminatedUnion('type', [
      z.object({ type: z.literal('mcq'), prompt, options: z.array(answer).length(4), correctOption: z.coerce.number().int().min(0).max(3) }),
      z.object({ type: z.literal('fill'), prompt, answer }),
    ])).max(20),
  }).superRefine(({ date, startTime }, context) => {
    if (plan) return
    const slots = slotsOn(date)
    if (!slots.length) context.addIssue({ code: 'custom', path: ['date'], message: 'Choose an upcoming class date.' })
    if (slots.length > 1 && !slots.some((slot) => slot.startTime === startTime)) {
      context.addIssue({ code: 'custom', path: ['startTime'], message: 'Choose a scheduled time.' })
    }
  })

  const { register, control, setValue, submit, formState: { errors, isSubmitting } } = useSaveForm({
    path, method: plan ? 'put' : 'post', schema, message: 'Lesson plan saved.', onSaved, timeout: 90000,
    defaults: {
      date: plan?.date ?? '', startTime: plan?.startTime ?? '', title: plan?.title ?? '',
      chapter: plan?.chapter ?? '', topic: plan?.topic ?? '', discussion: plan?.discussion ?? '',
      videos: (plan?.videos ?? []).map(({ title, videoId }) => ({ title, url: `https://www.youtube.com/watch?v=${videoId}` })),
      questions: plan?.questions ?? [],
    },
    payload: (values) => {
      const slots = slotsOn(values.date)
      const details = {
        ...values, removeMaterialIds: removed,
        ...(plan && { lessonPlanId: plan._id }),
        startTime: !plan && slots.length === 1 ? slots[0].startTime : values.startTime,
      }
      if (materials.length - removed.length + files.length > maxMaterials) {
        throw new Error('Keep up to five study materials per lesson plan.')
      }
      if (files.some(({ size }) => size === 0 || size > 8 * 1024 * 1024)) {
        throw new Error('Choose non-empty study materials up to 8 MB each.')
      }
      const formData = new FormData()
      formData.set('plan', JSON.stringify(details))
      for (const file of files) formData.append('materials', file)
      return formData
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

  return <form noValidate onSubmit={submit} className="space-y-4">
    <fieldset className="space-y-3 rounded-2xl border border-border bg-white p-4">
      <legend className="px-1 font-bold">Lesson details</legend>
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
    </fieldset>
    <LessonContentFields control={control} register={register} errors={errors} materials={materials}
      removed={removed} onFiles={setFiles} onToggleRemoval={(id) => setRemoved((current) =>
        current.includes(id) ? current.filter((item) => item !== id) : [...current, id])} />
    {errors.root && <p className="text-sm text-red-700" role="alert">{errors.root.message}</p>}
    <PrimaryButton type="submit" loading={isSubmitting} loadingLabel="Saving…">Save lesson plan</PrimaryButton>
    {!plan && <Action quiet onClick={onCancel}>Cancel</Action>}
  </form>
}

function LessonPlanPreview({ plan, materialEndpoint }) {
  return <div className="space-y-4 sm:space-y-5">
    <section className="rounded-3xl border border-primary/15 bg-linear-to-br from-primary-light via-white to-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <h3 className="min-w-0 text-2xl leading-tight font-bold tracking-tight wrap-anywhere sm:text-3xl">{plan.title}</h3>
        {plan.completedAt && <LessonCompletionBadge />}
      </div>
      <div role="group" aria-label="Class session" className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-medium text-primary-dark">
        <span className="inline-flex items-center gap-1.5"><CalendarDays size={16} aria-hidden="true" /><LessonDate value={plan.date} /></span>
        <span className="inline-flex items-center gap-1.5"><Clock3 size={16} aria-hidden="true" />
          {formatTime(plan.startTime)} – {formatTime(plan.endTime)}
        </span>
      </div>
      <dl className="mt-5 grid gap-2 text-sm min-[420px]:grid-cols-2 sm:gap-3">
        <div className="min-w-0 rounded-xl border border-primary/10 bg-white/80 px-3 py-2.5">
          <dt className="text-xs font-semibold text-secondary">Chapter</dt>
          <dd className="mt-1 font-semibold wrap-anywhere">{plan.chapter}</dd>
        </div>
        <div className="min-w-0 rounded-xl border border-primary/10 bg-white/80 px-3 py-2.5">
          <dt className="text-xs font-semibold text-secondary">Topic</dt>
          <dd className="mt-1 font-semibold wrap-anywhere">{plan.topic}</dd>
        </div>
      </dl>
    </section>
    <section className="space-y-4 rounded-2xl border border-border bg-white p-4 sm:p-5">
      <h3 className="flex items-center gap-2.5 text-base font-bold">
        <span className="grid size-9 place-items-center rounded-xl bg-primary-light text-primary-dark">
          <MessageSquareText size={18} aria-hidden="true" />
        </span>
        Discussion
      </h3>
      <p className="border-l-2 border-primary/20 pl-3 text-sm leading-7 whitespace-pre-wrap wrap-anywhere">{plan.discussion}</p>
    </section>
    <LessonContent plan={plan} materialEndpoint={materialEndpoint} inline showAnswers />
  </div>
}

function LessonHomeworkDialog({ workspacePath, batchId, plan, onClose, onPublished }) {
  const dialog = useRef(null)
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  const close = () => dialog.current?.close()
  return <dialog ref={dialog} aria-label="Add homework for this lesson" onClose={onClose}
    className="m-auto max-h-[92dvh] w-[calc(100%-1rem)] max-w-lg overflow-y-auto rounded-2xl bg-background text-heading shadow-xl backdrop:bg-heading/60">
    <header className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-border bg-white px-4 py-1">
      <h3 className="font-bold">Add homework</h3>
      <button type="button" className="org-icon-button shrink-0" aria-label="Close add homework" onClick={close}>
        <X size={20} aria-hidden="true" />
      </button>
    </header>
    <div className="p-3">
      <HomeworkForm path={workspacePath} initialBatchId={batchId} lesson={plan} onCancel={close} onSaved={() => {
        close()
        onClose()
        onPublished()
      }} />
    </div>
  </dialog>
}

function LessonClassPicker({ workspacePath, onSaved, onCancel }) {
  const classes = useCatalog(`${workspacePath}/class-options`)
  const [batchId, setBatchId] = useState('')
  const path = batchId ? `${workspacePath}/batches/${batchId}/lesson-plans` : null
  const plans = useResource(path ? `${path}?includeSlots=true` : null)
  const sessions = plans.data?.availableSessions ?? []
  const options = [
    { value: '', label: 'Select a class' },
    ...(classes.data ?? []).map(({ _id, name, batchCode }) => ({ value: _id, label: batchCode ? `${name} (${batchCode})` : name })),
  ]

  return <Resource resource={classes}>
    {classes.data?.length ? <div className="space-y-4">
      <Panel>
        <Field id="lesson-class" label="Class" value={batchId} options={options} onChange={(event) => setBatchId(event.target.value)} />
      </Panel>
      {path && <Resource resource={plans}>
        {sessions.length ? <PlanForm key={batchId} path={path} sessions={sessions} onSaved={onSaved} onCancel={onCancel} />
          : <Panel><p className="text-sm text-secondary">No unplanned sessions for this class in the next 12 weeks.</p></Panel>}
      </Resource>}
    </div> : <Panel><p className="text-sm text-secondary">Create an active class before adding a lesson plan.</p></Panel>}
  </Resource>
}

function LessonPlanDialog({ path, plan, sessions, onBack, onSaved, workspacePath, batchId, onHomeworkPublished, preview = false }) {
  const dialog = useRef(null)
  const backButton = useRef(null)
  const [addingHomework, setAddingHomework] = useState(false)
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
    backButton.current.focus()
  }, [])

  const title = preview ? 'Lesson Plan Preview' : plan ? 'Edit Lesson Plan' : 'Add New Lesson Plan'
  function close() {
    dialog.current.close()
    onBack()
  }
  const contentLayout = preview ? 'max-w-3xl px-4 sm:px-6' : 'max-w-lg px-3'

  return <dialog ref={dialog} aria-label={title} onClose={(event) => {
    if (event.target === event.currentTarget) onBack()
  }}
    className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-background text-heading">
    <header className="sticky top-0 z-10 border-b border-border bg-white pt-[env(safe-area-inset-top)]">
      <div className={`mx-auto flex ${contentLayout} items-center gap-2 py-2`}>
        <button ref={backButton} type="button" aria-label="Back to lesson plans"
          className="org-icon-button org-back-button" onClick={close}>
          <ArrowLeft size={23} aria-hidden="true" />
        </button>
        <h2 className="min-w-0 flex-1 text-lg font-bold">{title}</h2>
        {plan && !preview && <Action onClick={() => setAddingHomework(true)} aria-haspopup="dialog">
          <Plus size={16} aria-hidden="true" /> Add Homework
        </Action>}
      </div>
    </header>
    <div className={`mx-auto ${contentLayout} pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pt-5`}>
      {preview ? <LessonPlanPreview plan={plan} materialEndpoint={`${path}/${plan._id}/materials`} />
        : path ? <PlanForm path={path} plan={plan} sessions={sessions} onCancel={close} onSaved={onSaved} />
          : <LessonClassPicker workspacePath={workspacePath} onCancel={close} onSaved={onSaved} />}
    </div>
    {addingHomework && <LessonHomeworkDialog workspacePath={workspacePath} batchId={batchId} plan={plan}
      onClose={() => setAddingHomework(false)} onPublished={onHomeworkPublished} />}
  </dialog>
}

function LessonTimeline({ items, batch, workspacePath, onChanged, onHomeworkPublished, emptyMessage }) {
  const [dialog, setDialog] = useState(null)
  const [updating, setUpdating] = useState(false)
  if (!items.length) return <p className="text-xs text-secondary">{emptyMessage}</p>

  const pathFor = (plan) => `${workspacePath}/batches/${plan.batchId ?? batch?._id}/lesson-plans`
  const plansByDate = new Map()
  for (const plan of items) {
    if (!plansByDate.has(plan.date)) plansByDate.set(plan.date, [])
    plansByDate.get(plan.date).push(plan)
  }
  async function updatePlan(plan, action) {
    const deleting = action === 'delete'
    if (deleting && !window.confirm(`Delete the lesson plan “${plan.title}” and its study materials?`)) return
    setUpdating(true)
    try {
      await request(`${pathFor(plan)}/${plan._id}${deleting ? '' : '/complete'}`, { method: deleting ? 'delete' : 'patch' })
      onChanged(action)
      toast.success(deleting ? 'Lesson plan deleted.' : 'Lesson plan marked as completed.')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setUpdating(false)
    }
  }

  return <>
    <ul aria-label="Lesson plans by date" className="space-y-3">
      {[...plansByDate.keys()].sort().map((date) => <li key={date}
        className="relative flex items-center before:absolute before:-top-3 before:bottom-1/2 before:left-7 before:w-px before:bg-violet-300 first:before:hidden after:absolute after:top-1/2 after:bottom-0 after:left-7 after:w-px after:bg-violet-300 last:after:hidden">
        <LessonDayBadge date={date} />
        <span aria-hidden="true" className="w-2 shrink-0 border-t border-violet-300" />
        <ul className="min-w-0 flex-1 divide-y divide-violet-100 rounded-xl border border-violet-100 bg-white">
          {plansByDate.get(date).sort((a, b) => a.startTime.localeCompare(b.startTime)).map((plan) => {
            const lessonBatch = batch ?? plan.batch
            const canEdit = lessonBatch?.status === 'ACTIVE' &&
              scheduledTimes(lessonBatch, plan.date).some(({ startTime }) => startTime === plan.startTime)
            return <li className="relative px-3 py-2.5" key={plan._id}>
              <button type="button"
                className="absolute inset-0 cursor-pointer rounded-xl hover:bg-primary-light/30 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                aria-label={`Preview ${plan.title}`} aria-haspopup="dialog" onClick={() => setDialog({ plan, preview: true })} />
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  {!batch && lessonBatch?.name && <p className="mb-1 text-xs font-semibold text-primary-dark wrap-anywhere">{lessonBatch.name}</p>}
                  <LessonSummary plan={plan} showDate={false} showDiscussion={false} />
                </div>
                <LessonPlanActions plan={plan} disabled={updating}
                  onEdit={canEdit ? () => setDialog({ plan, preview: false }) : undefined}
                  onComplete={() => updatePlan(plan, 'complete')} onDelete={() => updatePlan(plan, 'delete')} />
              </div>
            </li>
          })}
        </ul>
      </li>)}
    </ul>
    {dialog && <LessonPlanDialog path={pathFor(dialog.plan)} plan={dialog.plan} preview={dialog.preview} sessions={[]}
      onBack={() => setDialog(null)} onSaved={() => { setDialog(null); onChanged() }}
      workspacePath={workspacePath} batchId={dialog.plan.batchId ?? batch?._id} onHomeworkPublished={onHomeworkPublished} />}
  </>
}

export default function ClassLessonPlans({ batch, workspacePath, onChanged }) {
  const path = `${workspacePath}/batches/${batch._id}/lesson-plans`
  const plans = useResource(`${path}?includeSlots=true`)
  const [adding, setAdding] = useState(false)
  const sessions = plans.data?.availableSessions ?? []
  const canAdd = batch.status === 'ACTIVE' && sessions.length > 0
  const items = plans.data?.plans ?? []

  function refresh() {
    plans.retry()
    onChanged()
  }

  return <section className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-bold">Lesson plans</h3>
      {batch.status === 'ACTIVE' && (canAdd || items.length > 0) && <Action quiet disabled={!canAdd} onClick={() => setAdding(true)}>
        {items.length ? 'Add another lesson plan' : 'Add lesson plan'}
      </Action>}
    </div>
    <Resource resource={plans}>
      {batch.status === 'ACTIVE' && !canAdd && <p className="text-xs text-secondary">No unplanned sessions in the next 12 weeks.</p>}
      <LessonTimeline items={items} batch={batch} workspacePath={workspacePath}
        onChanged={refresh} onHomeworkPublished={onChanged} emptyMessage="No lesson plans for this class yet." />
    </Resource>
    {adding && <LessonPlanDialog path={path} sessions={sessions} onBack={() => setAdding(false)} onSaved={() => {
      setAdding(false)
      refresh()
    }} />}
  </section>
}

export function LessonPlansMenu({ path, onChanged, onBack, adding, onAdd, onCloseAdd }) {
  const [page, setPage] = useState(1)
  const plans = useResource(`${path}/lesson-plans?page=${page}`)
  const items = plans.data?.items ?? []

  function refresh(action) {
    if (action === 'delete' && items.length === 1 && page > 1) setPage(page - 1)
    plans.retry()
    onChanged()
  }

  return <section aria-labelledby="lesson-plans-menu-title" className="space-y-3">
    <header className="org-workspace-bar flex items-center gap-2">
      <button type="button" className="org-icon-button org-back-button shrink-0" aria-label="Back to home" onClick={onBack}>
        <ArrowLeft size={23} aria-hidden="true" />
      </button>
      <h1 id="lesson-plans-menu-title" className="min-w-0 flex-1 font-bold">Lesson Plans</h1>
      <Action onClick={onAdd} aria-haspopup="dialog"><Plus size={16} aria-hidden="true" /> Add Lesson Plan</Action>
    </header>
    <Resource resource={plans}>
      <LessonTimeline items={items} workspacePath={path} onChanged={refresh}
        onHomeworkPublished={onChanged} emptyMessage="No lesson plans yet." />
    </Resource>
    <Pagination list={{ data: plans.data, page, setPage }} />
    {adding && <LessonPlanDialog workspacePath={path} onBack={onCloseAdd} onSaved={() => {
      onCloseAdd()
      refresh()
    }} />}
  </section>
}
