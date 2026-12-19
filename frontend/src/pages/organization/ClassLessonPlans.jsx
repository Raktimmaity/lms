import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowRight, BookOpen, CalendarDays, Check, CirclePlay, Clock3, CloudUpload, EllipsisVertical, ListChecks,
  MessageSquareText, Paperclip, Pencil, Plus, Trash2, X,
} from 'lucide-react'
import { useWatch } from 'react-hook-form'
import toast from 'react-hot-toast'
import { z } from 'zod'
import { Field } from '../../components/admin/fields.jsx'
import { useSaveForm, weekdays } from '../../components/admin/forms.js'
import { Action, Pagination, Panel, Resource } from '../../components/admin/ui.jsx'
import CalendarTimeline from '../../components/common/CalendarTimeline.jsx'
import LessonContent from '../../components/common/LessonContent.jsx'
import LessonSummary from '../../components/common/LessonSummary.jsx'
import { formatTime } from '../../components/common/formatTime.js'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { useCatalog, useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'
import { HomeworkForm } from './Homework.jsx'
import LessonContentFields, { maxMaterials, maxVideos } from './LessonContentFields.jsx'
import { practiceQuestionsSchema } from './practiceQuestionsSchema.js'
import PracticeQuestionFields from './PracticeQuestionFields.jsx'
import DeleteDialog from './DeleteDialog.jsx'

const steps = [
  { title: 'Class and time', label: 'Session', Icon: CalendarDays, fields: ['date', 'startTime'] },
  { title: 'Lesson details', label: 'Lesson', Icon: BookOpen, fields: ['title', 'chapter', 'topic', 'discussion'] },
  { title: 'Materials and videos', label: 'Materials', Icon: Paperclip, fields: ['videos'], optional: true },
  { title: 'Practice questions', label: 'Practice', Icon: ListChecks, optional: true },
]

const dateLabel = new Intl.DateTimeFormat('en-IN', {
  weekday: 'long', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
})

function LessonSteps({ step, heading }) {
  return <div className="mb-4 space-y-5">
    <ol aria-label="Lesson plan progress" className="isolate grid grid-cols-4">
      {steps.map(({ label, Icon }, index) => {
        const Symbol = index < step ? Check : Icon
        return <li key={label} aria-current={index === step ? 'step' : undefined}
          className="relative flex flex-col items-center gap-1.5">
          {index > 0 && <span aria-hidden="true" className={`absolute top-5 -left-1/2 z-0 h-0.5 w-full -translate-y-1/2 ${index <= step ? 'bg-primary' : 'bg-border'}`} />}
          <span className={`relative z-10 grid size-10 place-items-center rounded-full ring-4 ring-background ${index === step
            ? 'bg-primary text-white' : index < step ? 'bg-green-600 text-white' : 'border border-border bg-surface text-secondary'}`}>
            <Symbol size={19} aria-hidden="true" />
          </span>
          <span className={`text-xs font-semibold ${index <= step ? 'text-primary-dark' : 'text-secondary'}`}>{label}</span>
        </li>
      })}
    </ol>
    <div ref={heading} tabIndex={-1} aria-live="polite" className="outline-none">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xl font-bold tracking-tight">{steps[step].title}</h3>
        <span className="rounded-full bg-primary-light px-2.5 py-1 text-xs font-semibold text-primary-dark">Step {step + 1} of {steps.length}</span>
      </div>
      {steps[step].optional && <p className="mt-1 text-sm text-secondary">
        {step === 2 ? 'Add files or YouTube links, or select Next to skip.' : 'Add questions for students or save without them.'}
      </p>}
    </div>
  </div>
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
      {onComplete && !plan.completedAt && <button type="button" disabled={disabled} className="org-menu-action w-full text-left disabled:opacity-60"
        onClick={(event) => choose(event, onComplete)}>
        <Check size={16} aria-hidden="true" /> Mark as completed
      </button>}
      <button type="button" aria-haspopup="dialog" disabled={disabled} className="org-menu-action w-full text-left text-red-700! disabled:opacity-60"
        onClick={(event) => choose(event, onDelete)}>
        <Trash2 size={16} aria-hidden="true" /> Delete
      </button>
    </div>
  </details>
}

function LessonDetailsStep({ batchName, selected, control, register, errors, onStep }) {
  const discussion = useWatch({ control, name: 'discussion' }) ?? ''
  const sessionDate = selected && new Date(`${selected.date}T00:00:00Z`)
  return <div className="space-y-4">
    {sessionDate && <div className="flex items-center gap-3 rounded-2xl bg-primary-light p-3 text-primary-dark">
      <div className="grid size-14 shrink-0 place-content-center rounded-xl bg-surface text-center" aria-hidden="true">
        <span className="text-xs font-bold uppercase">{sessionDate.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })}</span>
        <span className="text-xl leading-tight font-bold">{sessionDate.getUTCDate()}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold wrap-anywhere">{batchName}</p>
        <p className="mt-0.5 text-xs">{dateLabel.format(sessionDate)}</p>
        {!selected.allDay && <p className="mt-0.5 text-xs font-semibold">{formatTime(selected.startTime)} – {formatTime(selected.endTime)} IST</p>}
      </div>
      {onStep && <button type="button" aria-label="Change class or time" onClick={() => onStep(0)}
        className="grid size-11 shrink-0 place-items-center rounded-xl hover:bg-surface focus-visible:outline-2">
        <Pencil size={18} aria-hidden="true" />
      </button>}
    </div>}
    <fieldset className="min-w-0 space-y-4 rounded-2xl border border-border bg-surface p-4 shadow-sm">
      <legend className="sr-only">Lesson details</legend>
      {!onStep && <h3 className="flex items-center gap-2 font-bold"><BookOpen size={18} className="text-primary-dark" aria-hidden="true" /> Lesson details</h3>}
      <Field label="Lesson title" placeholder="e.g. Using the simple past tense" maxLength={120}
        {...register('title')} error={errors.title?.message} />
      <div className="grid gap-4 min-[440px]:grid-cols-2">
        <Field label="Chapter" placeholder="e.g. Chapter 4" maxLength={120}
          {...register('chapter')} error={errors.chapter?.message} />
        <Field label="Topic" placeholder="e.g. Irregular verbs" maxLength={120}
          {...register('topic')} error={errors.topic?.message} />
      </div>
      <div className="border-t border-border pt-4">
        <Field label={<span className="flex items-center gap-2"><MessageSquareText size={17} className="text-primary-dark" aria-hidden="true" />Discussion notes</span>}
          multiline rows={6} maxLength={4000} placeholder="What will you cover? Include key points, examples and class activities."
          {...register('discussion')} error={errors.discussion?.message} />
        <p className="mt-1 text-right text-xs tabular-nums text-secondary">{discussion.length} / 4,000 characters</p>
      </div>
    </fieldset>
  </div>
}

function LessonFooter({ step = 0, onStep, onCancel, saving, disabled, editing = false }) {
  const last = editing || step === steps.length - 1
  return <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(30,15,60,0.06)]">
    <div className="mx-auto flex max-w-lg items-center gap-3 px-3 py-3">
      <Action quiet disabled={saving} onClick={step ? () => onStep(step - 1) : onCancel}>
        {step ? 'Back' : 'Cancel'}
      </Action>
      <div className="min-w-0 flex-1">
        <PrimaryButton type="submit" disabled={disabled} loading={saving} loadingLabel="Saving…">
          <span className="inline-flex items-center gap-2">
            {editing ? 'Save changes' : last ? 'Save lesson plan' : 'Next'}
            {!last && <ArrowRight size={18} aria-hidden="true" />}
          </span>
        </PrimaryButton>
      </div>
    </div>
  </footer>
}

function UploadProgress({ count, progress }) {
  const finished = progress === 100
  const dialog = useRef(null)
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])
  return <dialog ref={dialog} aria-label="Uploading study materials" onCancel={(event) => event.preventDefault()}
    className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-surface p-5 text-heading shadow-xl backdrop:bg-slate-950/40">
    <div className="space-y-4">
      <div role="status" className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-light text-primary-dark">
          {finished ? <Check size={22} aria-hidden="true" />
            : <CloudUpload className="motion-safe:animate-bounce" size={22} aria-hidden="true" />}
        </span>
        <span className="flex-1 font-semibold">{finished ? 'Saving lesson plan…' : `Uploading ${count} ${count === 1 ? 'file' : 'files'}…`}</span>
        {progress != null && <span className="font-bold text-primary-dark tabular-nums">{progress}%</span>}
      </div>
      <div role="progressbar" aria-label="Study materials upload" aria-valuenow={progress ?? undefined}
        className="h-2.5 overflow-hidden rounded-full bg-primary-light">
        <div className={`h-full rounded-full motion-safe:transition-[width] motion-safe:duration-300 ${finished ? 'bg-green-600' : 'bg-primary'} ${progress == null ? 'motion-safe:animate-pulse' : ''}`}
          style={{ width: progress == null ? '100%' : `${progress}%` }} />
      </div>
    </div>
  </dialog>
}

function PlanForm({ sessions, path, plan, onSaved, onCancel, step, onStep, batchName }) {
  const [files, setFiles] = useState([])
  const [removed, setRemoved] = useState([])
  const [uploadProgress, setUploadProgress] = useState(null)
  const materials = plan?.materials ?? []
  const fileError = materials.length - removed.length + files.length > maxMaterials
    ? 'Keep up to 10 study materials per lesson plan.'
    : files.some(({ size }) => size === 0 || size > 8 * 1024 * 1024)
      ? 'Choose non-empty study materials up to 8 MB each.' : ''
  const slotsOn = (date) => sessions.filter((slot) => slot.date === date)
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
    })).max(maxVideos),
    questions: practiceQuestionsSchema,
  }).superRefine(({ date, startTime }, context) => {
    if (plan) return
    const slots = slotsOn(date)
    if (!slots.length) context.addIssue({ code: 'custom', path: ['date'], message: 'Choose an upcoming class date.' })
    if (slots.length > 1 && !slots.some((slot) => slot.startTime === startTime)) {
      context.addIssue({ code: 'custom', path: ['startTime'], message: 'Choose a scheduled time.' })
    }
  })

  const { register, control, setValue, trigger, submit, formState: { errors, isSubmitting } } = useSaveForm({
    path, method: plan ? 'put' : 'post', schema, message: 'Lesson plan saved.', onSaved, timeout: files.length ? 300000 : 90000,
    onUploadProgress: files.length ? ({ loaded, total }) => {
      if (total) setUploadProgress(Math.min(100, Math.floor(loaded * 100 / total)))
    } : undefined,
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
      if (fileError) throw new Error(fileError)
      setUploadProgress(null)
      const formData = new FormData()
      formData.set('plan', JSON.stringify(details))
      for (const file of files) formData.append('materials', file)
      return formData
    },
  })
  const date = useWatch({ control, name: 'date' })
  const slots = slotsOn(date)
  const [showAllDates, setShowAllDates] = useState(false)
  const dates = [...new Set(sessions.map((slot) => slot.date))]
  const visibleDates = showAllDates ? dates : dates.slice(0, 4)
  if (!showAllDates && date && dates.includes(date) && !visibleDates.includes(date)) visibleDates[3] = date
  function chooseDate(value) {
    if (value === date) return
    setValue('startTime', '')
    setValue('date', value, { shouldDirty: true })
    void trigger(errors.startTime ? ['date', 'startTime'] : 'date')
  }

  const [startTime, title] = useWatch({ control, name: ['startTime', 'title'] })
  const selected = slots.length === 1 ? slots[0] : slots.find((slot) => slot.startTime === startTime)
  const last = Boolean(plan) || step === steps.length - 1
  async function advance(event) {
    event.preventDefault()
    if (step === 2 && fileError) return
    if (await trigger(steps[step].fields, { shouldFocus: true })) onStep(step + 1)
  }

  return <form noValidate onSubmit={last ? submit : advance} className="space-y-4" aria-busy={isSubmitting}>
    {isSubmitting && files.length > 0 && <UploadProgress count={files.length} progress={uploadProgress} />}
    {!plan && step > 1 && selected && <div className="rounded-2xl bg-primary-light p-4 text-primary-dark">
      <p className="font-bold wrap-anywhere">{title}</p>
      <p className="mt-1 text-sm wrap-anywhere">{batchName}</p>
      <p className="mt-2 flex items-center gap-2 text-sm"><CalendarDays size={16} aria-hidden="true" />
        {dateLabel.format(new Date(`${date}T00:00:00Z`))}
      </p>
      {!selected.allDay && <p className="mt-1 flex items-center gap-2 text-sm"><Clock3 size={16} aria-hidden="true" />
        {formatTime(selected.startTime)} – {formatTime(selected.endTime)} IST
      </p>}
    </div>}
    {!plan && <fieldset hidden={step !== 0} className="min-w-0 space-y-3 rounded-2xl border border-border bg-surface p-4">
      <legend className="px-1 font-bold">{sessions[0]?.allDay ? 'Choose a lesson date' : 'Choose a session'}</legend>
      {step === 0 && batchName && <p className="text-sm font-semibold text-primary-dark wrap-anywhere">{batchName}</p>}
      <div role="group" aria-label="Next available dates" className="grid grid-cols-4 gap-2">
        {visibleDates.map((value) => {
          const day = new Date(`${value}T00:00:00Z`)
          const parts = dateLabel.formatToParts(day)
          const part = (type) => parts.find((entry) => entry.type === type).value
          return <button key={value} type="button" aria-label={dateLabel.format(day)} aria-pressed={date === value}
            onClick={() => chooseDate(value)}
            className="flex flex-col items-center rounded-xl border border-border bg-background py-2 text-xs font-medium hover:border-primary aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-white">
            <span>{part('weekday').slice(0, 3)}</span>
            <span className="my-0.5 text-xl font-bold">{part('day')}</span>
            <span>{part('month')}</span>
          </button>
        })}
      </div>
      {dates.length > 4 && <button type="button" aria-expanded={showAllDates}
        onClick={() => setShowAllDates(!showAllDates)} className="min-h-11 w-full text-sm font-semibold text-primary-dark">
        {showAllDates ? 'Show fewer dates' : 'Show more dates'}
      </button>}
      {errors.date && <p role="alert" className="text-sm text-red-700">{errors.date.message}</p>}
      {slots.length > 0 && !slots[0].allDay && <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Class time (IST)</legend>
        {slots.map((slot) => <label key={slot.startTime}
          className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 text-sm font-semibold ${selected === slot
            ? 'border-primary bg-primary-light text-primary-dark' : 'border-border'}`}>
          <Clock3 size={17} aria-hidden="true" />
          {formatTime(slot.startTime)} – {formatTime(slot.endTime)}
          {slots.length === 1 ? <Check className="ml-auto" size={18} aria-hidden="true" />
            : <input type="radio" {...register('startTime')} value={slot.startTime} className="ml-auto size-4 accent-primary" />}
        </label>)}
        {slots.length > 1 && errors.startTime && <p role="alert" className="text-sm text-red-700">{errors.startTime.message}</p>}
      </fieldset>}
    </fieldset>}
    {(plan || step === 1) && <LessonDetailsStep batchName={batchName} selected={plan ?? selected} control={control}
      register={register} errors={errors} onStep={plan ? undefined : onStep} />}
    <div hidden={!plan && step !== 2} className="space-y-4">
      <LessonContentFields control={control} register={register} errors={errors} materials={materials} files={files} saving={isSubmitting}
        removed={removed} onFiles={setFiles} onToggleRemoval={(id) => setRemoved((current) =>
          current.includes(id) ? current.filter((item) => item !== id) : [...current, id])} />
      {fileError && <p role="alert" className="text-sm text-red-700">{fileError}</p>}
    </div>
    <div hidden={!plan && step !== 3}>
      <PracticeQuestionFields control={control} register={register} errors={errors} />
    </div>
    {errors.root && last && <p className="text-sm text-red-700" role="alert">{errors.root.message}</p>}
    <LessonFooter step={step} editing={Boolean(plan)} onStep={onStep} onCancel={onCancel} saving={isSubmitting} />
  </form>
}

function LessonPlanPreview({ plan, batchName, materialEndpoint }) {
  const sections = useRef({})
  const date = new Date(`${plan.date}T00:00:00Z`)
  const links = [
    { key: 'materials', label: 'Files', Icon: Paperclip },
    { key: 'videos', label: 'Videos', Icon: CirclePlay },
    { key: 'questions', label: 'Practice', Icon: ListChecks },
  ].filter(({ key }) => plan[key]?.length)

  function jumpTo(key) {
    const section = sections.current[key]
    section?.focus({ preventScroll: true })
    section?.scrollIntoView({ block: 'start' })
  }

  return <div className="space-y-4">
    <section aria-labelledby="lesson-preview-title" className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
      <div className="space-y-4 bg-linear-to-br from-violet-700 to-indigo-950 p-4 text-white sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-2 text-sm font-semibold text-violet-100">
            <BookOpen size={18} className="shrink-0" aria-hidden="true" />
            <span className="wrap-anywhere">{batchName || 'Lesson plan'}</span>
          </span>
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${plan.completedAt ? 'bg-green-600' : 'bg-white/15'}`}>
            {plan.completedAt && <Check size={14} aria-hidden="true" />}
            {plan.completedAt ? 'Completed' : 'Not completed'}
          </span>
        </div>
        <h3 id="lesson-preview-title" className="text-2xl leading-tight font-bold tracking-tight wrap-anywhere sm:text-3xl">{plan.title}</h3>
        <div className="flex items-center gap-3 border-t border-white/20 pt-4">
          <time dateTime={plan.date} aria-label={dateLabel.format(date)}
            className="grid size-14 shrink-0 place-content-center rounded-xl bg-white text-center text-violet-950">
            <span className="text-xs font-bold uppercase">{date.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })}</span>
            <span className="text-xl leading-tight font-bold">{date.getUTCDate()}</span>
          </time>
          <div>
            <p className="text-sm font-semibold">{dateLabel.format(date)}</p>
            {!plan.allDay && <p className="mt-1 flex items-center gap-1.5 text-sm text-violet-100">
              <Clock3 size={15} aria-hidden="true" /> {formatTime(plan.startTime)} – {formatTime(plan.endTime)} IST
            </p>}
          </div>
        </div>
      </div>
      <dl className="grid gap-4 p-4 text-sm min-[400px]:grid-cols-2 sm:px-6">
        {[['Chapter', plan.chapter], ['Topic', plan.topic]].map(([label, value]) =>
          <div key={label} className="min-w-0">
            <dt className="text-xs font-semibold text-secondary">{label}</dt>
            <dd className="mt-1 font-semibold wrap-anywhere">{value}</dd>
          </div>)}
      </dl>
    </section>
    {links.length > 0 && <nav aria-label="Jump to lesson content" className="flex flex-wrap gap-2">
      {links.map(({ key, label, Icon }) => <button key={key} type="button" onClick={() => jumpTo(key)}
        className="flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-2 text-xs font-semibold text-primary-dark hover:bg-primary-light sm:text-sm">
        <Icon size={16} aria-hidden="true" /> {label}
        <span className="rounded-full bg-primary-light px-1.5 py-0.5 tabular-nums">{plan[key].length}</span>
      </button>)}
    </nav>}
    <section className="space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-sm sm:p-5">
      <h3 className="flex items-center gap-2.5 font-bold">
        <span className="grid size-9 place-items-center rounded-xl bg-primary-light text-primary-dark">
          <MessageSquareText size={18} aria-hidden="true" />
        </span>
        Discussion notes
      </h3>
      <p className="text-sm leading-7 whitespace-pre-wrap wrap-anywhere sm:text-base">{plan.discussion}</p>
    </section>
    <LessonContent plan={plan} materialEndpoint={materialEndpoint} inline showAnswers sectionRefs={sections} />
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

function LessonClassPicker({ workspacePath, onSaved, onCancel, step, onStep }) {
  const classes = useCatalog(`${workspacePath}/class-options`)
  const [batchId, setBatchId] = useState('')
  const path = batchId ? `${workspacePath}/batches/${batchId}/lesson-plans` : null
  const plans = useResource(path ? `${path}?includeSlots=true` : null)
  const sessions = plans.data?.availableSessions ?? []
  const options = [
    { value: '', label: 'Select a class' },
    ...(classes.data ?? []).map(({ _id, name, batchCode }) => ({ value: _id, label: batchCode ? `${name} (${batchCode})` : name })),
  ]

  return <>
    {!sessions.length && <LessonFooter disabled onCancel={onCancel} />}
    <Resource resource={classes}>
    {classes.data?.length ? <div className="space-y-4">
      {step === 0 && <Panel>
        {classes.data.length <= 4 ? <fieldset className="space-y-2">
          <legend className="mb-1 font-bold">Choose a class</legend>
          {classes.data.map(({ _id, name, batchCode }) => <label key={_id}
            className="flex cursor-pointer items-center gap-3 rounded-xl border border-border p-3 has-checked:border-primary has-checked:bg-primary-light">
            <BookOpen size={19} aria-hidden="true" className="shrink-0 text-primary-dark" />
            <span className="min-w-0 flex-1 text-sm font-semibold wrap-anywhere">{name}
              {batchCode && <span className="block text-xs font-normal text-secondary">{batchCode}</span>}
            </span>
            <input type="radio" name="lesson-class" value={_id} checked={batchId === _id}
              onChange={() => setBatchId(_id)} className="size-4 shrink-0 accent-primary" />
          </label>)}
        </fieldset> : <Field id="lesson-class" label="Class" value={batchId} options={options} onChange={(event) => setBatchId(event.target.value)} />}
      </Panel>}
      {path && <Resource resource={plans}>
        {sessions.length ? <PlanForm key={batchId} path={path} sessions={sessions} onSaved={onSaved} onCancel={onCancel}
          step={step} onStep={onStep} batchName={step ? classes.data.find((item) => item._id === batchId)?.name : ''} />
          : <Panel><p className="text-sm text-secondary">No unplanned sessions for this class in the next 12 weeks.</p></Panel>}
      </Resource>}
    </div> : <Panel><p className="text-sm text-secondary">Create an active class before adding a lesson plan.</p></Panel>}
    </Resource>
  </>
}

function LessonPlanDialog({ path, plan, sessions, onBack, onSaved, workspacePath, batchId, batchName, onHomeworkPublished, preview = false }) {
  const dialog = useRef(null)
  const backButton = useRef(null)
  const [addingHomework, setAddingHomework] = useState(false)
  const [step, setStep] = useState(0)
  const heading = useRef(null)
  const creating = !plan && !preview
  function changeStep(next) {
    setStep(next)
    dialog.current.scrollTop = 0
    heading.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
    backButton.current.focus()
  }, [])

  const title = preview ? 'Lesson Plan Preview' : plan ? 'Edit Lesson Plan' : 'Add New Lesson Plan'
  function close() {
    dialog.current.close()
  }
  const contentLayout = preview ? 'max-w-3xl px-4 sm:px-6' : 'max-w-lg px-3'

  return <dialog ref={dialog} aria-label={title} onClose={(event) => {
    if (event.target === event.currentTarget) onBack()
  }}
    className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-background text-heading">
    <header className="sticky top-0 z-10 border-b border-border bg-white pt-[env(safe-area-inset-top)]">
      <div className={`mx-auto flex ${contentLayout} items-center gap-2 py-2`}>
        <button ref={backButton} type="button" aria-label={step ? 'Back to previous step' : 'Back to lesson plans'}
          className="org-icon-button org-back-button" onClick={step ? () => changeStep(step - 1) : close}>
          <ArrowLeft size={23} aria-hidden="true" />
        </button>
        <h2 className="min-w-0 flex-1 text-lg font-bold">{title}</h2>
        {plan && !preview && <Action onClick={() => setAddingHomework(true)} aria-haspopup="dialog">
          <Plus size={16} aria-hidden="true" /> Add Homework
        </Action>}
      </div>
    </header>
    <div className={`mx-auto ${contentLayout} pt-4 sm:pt-5 ${!preview ? 'pb-[calc(6rem+env(safe-area-inset-bottom))]' : 'pb-[max(1rem,env(safe-area-inset-bottom))]'}`}>
      {creating && <LessonSteps step={step} heading={heading} />}
      {preview ? <LessonPlanPreview plan={plan} batchName={batchName} materialEndpoint={`${path}/${plan._id}/materials`} />
        : path ? <PlanForm path={path} plan={plan} sessions={sessions} onCancel={close} onSaved={onSaved}
          batchName={batchName} step={step} onStep={changeStep} />
          : <LessonClassPicker workspacePath={workspacePath} onCancel={close} onSaved={onSaved} step={step} onStep={changeStep} />}
    </div>
    {addingHomework && <LessonHomeworkDialog workspacePath={workspacePath} batchId={batchId} plan={plan}
      onClose={() => setAddingHomework(false)} onPublished={onHomeworkPublished} />}
  </dialog>
}

function BatchLessonCards({ items, batch, updating, updatePlan, open }) {
  return <CalendarTimeline items={items} label="Lesson plans by date" renderItem={(plan) => {
    const done = Boolean(plan.completedAt)
    const canEdit = batch.status === 'ACTIVE' && (plan.allDay || scheduledTimes(batch, plan.date).some((slot) => slot.startTime === plan.startTime))
    return <div className="px-3">
      <div className="flex items-start gap-1">
        <button type="button" aria-label={`Preview ${plan.title}`} aria-haspopup="dialog"
          onClick={() => open({ plan, preview: true })}
          className="min-w-0 flex-1 space-y-1.5 rounded-xl py-3 text-left focus-visible:outline-primary">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-primary-dark">
            {!plan.allDay && <span className="inline-flex items-center gap-1"><Clock3 size={14} aria-hidden="true" />{formatTime(plan.startTime)} – {formatTime(plan.endTime)}</span>}
          </span>
          <span className="block font-bold leading-snug wrap-anywhere">{plan.title}</span>
          <span className="block text-sm text-secondary wrap-anywhere">{plan.chapter} · {plan.topic}</span>
        </button>
        <LessonPlanActions plan={plan} disabled={updating}
          onEdit={canEdit ? () => open({ plan, preview: false }) : undefined}
          onDelete={() => updatePlan(plan, 'delete')} />
      </div>
      <button type="button" role="switch" aria-checked={done} aria-label={`Completed: ${plan.title}`}
        disabled={updating} onClick={() => updatePlan(plan, done ? 'incomplete' : 'complete')}
        className="group flex min-h-12 w-full items-center justify-between gap-2 border-t border-border py-2 text-sm font-semibold disabled:opacity-60">
        <span className={done ? 'rounded-full bg-green-600 px-2.5 py-1 text-xs font-semibold text-white' : 'text-secondary'}>{done ? 'Completed' : 'Not completed'}</span>
        <span aria-hidden="true" className="relative h-6 w-11 shrink-0 rounded-full bg-slate-500 transition-colors group-aria-checked:bg-green-600">
          <span className="absolute top-0.5 left-0.5 grid size-5 place-items-center rounded-full bg-white text-green-700 shadow-sm motion-safe:transition-transform group-aria-checked:translate-x-5">
            {done && <Check size={14} strokeWidth={3} />}
          </span>
        </span>
      </button>
    </div>
  }} />
}

function LessonTimeline({ items, batch, workspacePath, onChanged, onHomeworkPublished, emptyMessage }) {
  const [dialog, setDialog] = useState(null)
  const [updating, setUpdating] = useState(false)
  const [completion, setCompletion] = useState({})
  const [pendingDeletion, setPendingDeletion] = useState(null)
  if (!items.length) return <p className="rounded-xl bg-background p-4 text-center text-sm text-secondary">{emptyMessage}</p>

  const pathFor = (plan) => `${workspacePath}/batches/${plan.batchId ?? batch?._id}/lesson-plans`
  async function deletePlan() {
    await request(`${pathFor(pendingDeletion)}/${pendingDeletion._id}`, { method: 'delete' })
    setPendingDeletion(null)
    onChanged('delete')
    toast.success('Lesson plan deleted.')
  }

  async function updatePlan(plan, action) {
    if (action === 'delete') {
      setPendingDeletion(plan)
      return
    }
    setUpdating(true)
    try {
      const completed = action === 'complete'
      const saved = await request(`${pathFor(plan)}/${plan._id}/complete`, { method: 'patch', data: { completed } })
      if (batch) {
        setCompletion((current) => ({ ...current, [plan._id]: saved.completedAt ?? null }))
      } else onChanged(action)
      toast.success(completed ? 'Lesson marked as completed.' : 'Lesson marked as not completed.')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setUpdating(false)
    }
  }

  return <>
    {batch ? <BatchLessonCards batch={batch} updating={updating} updatePlan={updatePlan} open={setDialog}
      items={items.map((plan) => Object.hasOwn(completion, plan._id) ? { ...plan, completedAt: completion[plan._id] } : plan)} />
      : <CalendarTimeline items={items} label="Lesson plans by date" renderItem={(plan) => {
      const lessonBatch = batch ?? plan.batch
      const canEdit = lessonBatch?.status === 'ACTIVE' &&
        (plan.allDay || scheduledTimes(lessonBatch, plan.date).some(({ startTime }) => startTime === plan.startTime))
      return <div className="px-3 py-2.5">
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
      </div>
    }} />}
    {pendingDeletion && <DeleteDialog label="Delete lesson plan" onConfirm={deletePlan} onClose={() => setPendingDeletion(null)}>
      This will permanently delete <strong className="text-heading">{pendingDeletion.title}</strong> and its study materials. This can’t be undone.
    </DeleteDialog>}
    {dialog && <LessonPlanDialog path={pathFor(dialog.plan)} batchName={batch?.name ?? dialog.plan.batch?.name} plan={dialog.plan} preview={dialog.preview} sessions={[]}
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
      <h3 className="flex items-center gap-2 font-bold"><BookOpen size={18} className="text-primary-dark" aria-hidden="true" />Lesson plans</h3>
      {batch.status === 'ACTIVE' && (canAdd || items.length > 0) && <button type="button" disabled={!canAdd} onClick={() => setAdding(true)}
        className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-primary px-3 text-sm font-semibold text-white disabled:opacity-50">
        <Plus size={16} aria-hidden="true" /> Add lesson plan
      </button>}
    </div>
    {batch.batchType === 'private' && batch.status !== 'ACTIVE' && <p className="text-sm text-secondary">Activate this room in Settings to add lessons.</p>}
    <Resource resource={plans}>
      {batch.status === 'ACTIVE' && !canAdd && <p className="text-xs text-secondary">No unplanned sessions in the next 12 weeks.</p>}
      <LessonTimeline items={items} batch={batch} workspacePath={workspacePath}
        onChanged={refresh} onHomeworkPublished={onChanged} emptyMessage="No lesson plans for this class yet." />
    </Resource>
    {adding && <LessonPlanDialog path={path} batchName={batch.name} sessions={sessions} onBack={() => setAdding(false)} onSaved={() => {
      setAdding(false)
      refresh()
    }} />}
  </section>
}

export function LessonPlansMenu({ path, onChanged, onBack, backLabel = 'Back to home', adding, onAdd, onCloseAdd }) {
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
      <button type="button" className="org-icon-button org-back-button shrink-0" aria-label={backLabel} onClick={onBack}>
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
