import { useId, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, CalendarDays, ChevronRight, ClipboardCheck, CloudUpload, EllipsisVertical, FileText, ListChecks, Paperclip, Pencil, Plus, Trash2, Undo2, X } from 'lucide-react'
import { useSelector } from 'react-redux'
import { useWatch } from 'react-hook-form'
import toast from 'react-hot-toast'
import { z } from 'zod'
import { Field } from '../../components/admin/fields.jsx'
import { useSaveForm } from '../../components/admin/forms.js'
import { batchCategory } from '../../components/batches/batchPolicy.js'
import { Action, Pagination, Panel, Resource } from '../../components/admin/ui.jsx'
import { testSchedule, testStartInput } from '../../components/common/classTest.js'
import FileTypeIcon from '../../components/common/FileTypeIcon.jsx'
import { LessonDate } from '../../components/common/LessonSummary.jsx'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { useCatalog, useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'
import { clearTestDraft, readTestDraft, useTestDraft } from './classTestDraft.js'
import ClassTestPreview from './ClassTestPreview.jsx'
import ClassTestQuestions from './ClassTestQuestions.jsx'
import FormSteps from './FormSteps.jsx'
import PracticeQuestionFields from './PracticeQuestionFields.jsx'
import { classTestQuestionsSchema, practiceQuestionsSchema } from './practiceQuestionsSchema.js'
import TeacherHomeworkReview from './TeacherHomeworkReview.jsx'

const schema = z.object({
  batchId: z.string().min(1, 'Choose a class.'),
  lessonPlanId: z.string().min(1, 'Choose a lesson plan.'),
  title: z.string().trim().min(1, 'Enter a homework title.').max(120),
  instructions: z.string().trim().min(1, 'Enter the homework instructions.').max(5000),
  dueDate: z.union([z.iso.date('Choose a valid due date.'), z.literal('')]),
})
const editSchema = schema.omit({ batchId: true, lessonPlanId: true }).extend({
  instructions: z.string().trim().max(5000),
})
const testStart = z.iso.datetime({ local: true, precision: -1, error: 'Choose the test start date and time.' })
const editTestSchema = editSchema.omit({ dueDate: true }).extend({ startsAt: testStart.optional() })
const createSchema = z.discriminatedUnion('type', [
  schema.extend({ type: z.literal('file') }),
  schema.extend({
    type: z.literal('practice'),
    instructions: z.string().trim().max(5000),
    questions: practiceQuestionsSchema.min(1, 'Add at least one practice question.'),
  }),
  schema.omit({ batchId: true, lessonPlanId: true, dueDate: true }).extend({
    type: z.literal('class-test'),
    className: z.string().min(1, 'Choose a class.'),
    chapter: z.string().trim().max(120).optional(),
    topic: z.string().trim().max(120).optional(),
    instructions: z.string().trim().max(5000),
    startsAt: testStart.refine((value) => Date.parse(value + ':00+05:30') > Date.now(), {
      message: 'Choose a future test start time.',
    }),
    durationMinutes: z.number().int().min(1).max(360),
    questions: classTestQuestionsSchema,
  }),
])
const maxAttachments = 5
const maxAttachmentBytes = 8 * 1024 * 1024

function attachmentError(file) {
  if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== 'application/pdf')) {
    return 'Select PDF files for homework attachments.'
  }
  if (!file.size || file.size > maxAttachmentBytes) return 'Each PDF must be non-empty and 8 MB or smaller.'
  return ''
}

const homeworkSteps = [
  { title: 'Choose a lesson', label: 'Lesson', Icon: BookOpen, fields: ['batchId', 'lessonPlanId'] },
  { title: 'Homework details', label: 'Details', Icon: ClipboardCheck, fields: ['title', 'dueDate'] },
  { title: 'Choose a homework type', label: 'Type', Icon: ListChecks, fields: ['type'] },
  { title: 'Homework content', label: 'Content', Icon: Paperclip },
]


const defaultTestInstructions = [
  '1. Keep this window open. Do not refresh or close it during the test.',
  '2. Stay connected to the internet and watch the timer.',
  '3. Review your answers before submitting. When time runs out, the test automatically submits your answers.',
].join('\n')

const classTestSteps = [
  { title: 'Choose a class', label: 'Class', Icon: BookOpen, fields: ['className'] },
  { title: 'Test details', label: 'Details', Icon: CalendarDays, fields: ['title', 'chapter', 'topic', 'instructions', 'startsAt', 'durationMinutes'] },
  { title: 'Add questions', label: 'Questions', Icon: ListChecks, fields: ['questions'] },
  { title: 'Preview class test', label: 'Preview', Icon: ClipboardCheck },
]

function homeworkRoomGroup(room) {
  const category = batchCategory(room)
  if (category === 'special') return { id: 'special', label: 'Special rooms' }
  const name = room?.className?.trim()
  return name ? { id: `class:${name}`, label: name } : { id: 'other', label: 'Other rooms' }
}

function groupHomeworkRooms(rooms) {
  const groups = new Map()
  for (const room of rooms) {
    if (batchCategory(room) === 'private') continue
    const { id, label } = homeworkRoomGroup(room)
    if (!groups.has(id)) groups.set(id, { id, label, rooms: [] })
    groups.get(id).rooms.push(room)
  }
  return [...groups.values()].sort((first, second) =>
    Number(!first.id.startsWith('class:')) - Number(!second.id.startsWith('class:'))
    || first.label.localeCompare(second.label, undefined, { numeric: true }))
}

function HomeworkAttachmentFields({ existing, removed, setRemoved, files, setFiles, saving }) {
  const hint = useId()
  const [dragging, setDragging] = useState(false)
  const [notice, setNotice] = useState('')
  const count = existing.length - removed.length + files.length
  const remaining = Math.max(0, maxAttachments - count)

  function addFiles(list) {
    if (saving || !list.length) return
    const incoming = Array.from(list)
    if (incoming.length > remaining) {
      setNotice(remaining ? `Choose up to ${remaining} more ${remaining === 1 ? 'PDF' : 'PDFs'}.` : 'Remove a PDF before adding another.')
      return
    }
    const error = incoming.map(attachmentError).find(Boolean)
    if (error) {
      setNotice(error)
      return
    }
    setNotice('')
    setFiles((previous) => [...previous, ...incoming])
  }

  function toggleRemoval(id) {
    const restoring = removed.includes(id)
    if (restoring && !remaining) {
      setNotice('Remove a PDF before restoring this one.')
      return
    }
    setNotice('')
    setRemoved((previous) => restoring ? previous.filter((value) => value !== id) : [...previous, id])
  }

  return <fieldset disabled={saving} className="min-w-0 space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-sm">
    <legend className="sr-only">PDF attachments</legend>
    <div className="flex items-center gap-2">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-light text-primary-dark">
        <Paperclip size={18} aria-hidden="true" />
      </span>
      <h4 className="flex-1 font-bold">PDF attachments</h4>
      <span aria-live="polite" className="rounded-full bg-primary-light px-2.5 py-1 text-xs font-semibold text-primary-dark">
        {count} / {maxAttachments}
      </span>
    </div>
    <label onDragOver={(event) => { event.preventDefault(); if (!saving && remaining) setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files) }}
      className={`flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-5 text-center focus-within:ring-2 focus-within:ring-primary [&>*]:pointer-events-none
        ${dragging ? 'border-primary bg-primary-light' : 'border-border bg-background'} ${remaining && !saving ? 'cursor-pointer hover:border-primary' : ''}`}>
      <CloudUpload size={29} className="text-primary-dark" aria-hidden="true" />
      <span className="text-sm font-semibold">{remaining ? 'Drop PDFs here or choose files' : 'Attachment limit reached'}</span>
      <span id={hint} className="text-xs text-secondary">Optional · Up to 8 MB per PDF</span>
      {remaining > 0 && <>
        <span className="mt-1 rounded-xl bg-primary-dark px-4 py-2 text-sm font-semibold text-white">
          {count ? 'Add PDFs' : 'Choose PDFs'}
        </span>
        <input type="file" multiple accept=".pdf,application/pdf" aria-label="Choose PDF attachments" aria-describedby={hint} className="sr-only"
          onChange={(event) => { addFiles(event.currentTarget.files); event.currentTarget.value = '' }} />
      </>}
    </label>
    {notice && <p role="alert" className="text-sm text-red-700">{notice}</p>}
    {existing.map((file) => {
      const deleted = removed.includes(file._id)
      return <div key={file._id} className="flex items-center gap-2 rounded-xl border border-border p-2 text-sm">
        <FileTypeIcon file={file} />
        <span className={`min-w-0 flex-1 wrap-anywhere ${deleted ? 'text-secondary line-through' : ''}`}>{file.name}</span>
        <button type="button" aria-label={`${deleted ? 'Restore' : 'Remove'} ${file.name}`}
          onClick={() => toggleRemoval(file._id)}
          className="grid size-11 shrink-0 place-items-center rounded-xl text-primary-dark hover:bg-primary-light">
          {deleted ? <Undo2 size={18} aria-hidden="true" /> : <Trash2 size={18} aria-hidden="true" />}
        </button>
      </div>
    })}
    {files.length > 0 && <ul aria-label="Selected PDF attachments" className="divide-y divide-border">
      {files.map((file, index) => <li key={index} className="flex items-center gap-2 py-2">
        <FileTypeIcon file={file} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold wrap-anywhere">{file.name}</p>
          <p className="text-xs text-secondary">
            {file.size < 1024 * 1024 ? `${Math.ceil(file.size / 1024)} KB` : `${(file.size / (1024 * 1024)).toFixed(1)} MB`}
          </p>
        </div>
        <button type="button" aria-label={`Remove ${file.name}`} onClick={() => {
          setNotice('')
          setFiles((previous) => previous.filter((_, fileIndex) => fileIndex !== index))
        }} className="grid size-11 shrink-0 place-items-center rounded-xl text-red-700 hover:bg-red-50">
          <X size={18} aria-hidden="true" />
        </button>
      </li>)}
    </ul>}
  </fieldset>
}

export function HomeworkForm({ path, draftKey, draft, assignment, initialBatchId, initialGroupId, rooms, lesson, classTests = false, onSaved, onCancel, step: editorStep, onStep }) {
  const [selectedGroupId, setSelectedGroupId] = useState(initialGroupId ?? '')
  const firstStep = lesson ? 1 : 0
  const [localStep, setLocalStep] = useState(firstStep)
  const step = editorStep ?? localStep
  const heading = useRef(null)
  const availableGroups = groupHomeworkRooms((rooms?.data ?? []).filter(({ status }) => status === 'ACTIVE'))
  const testGroups = availableGroups.filter(({ id }) => id.startsWith('class:'))
  const availableRooms = availableGroups.find(({ id }) => id === selectedGroupId)?.rooms ?? []
  const [excelBusy, setExcelBusy] = useState(false)
  const [files, setFiles] = useState([])
  const [removed, setRemoved] = useState([])
  const existing = assignment?.attachments ?? []
  const editingTest = assignment?.type === 'class-test'
  const savedStart = editingTest ? testStartInput(assignment.startsAt) : ''
  const [canReschedule] = useState(() => editingTest && Date.parse(assignment.startsAt) > Date.now())

  function homeworkPayload(values) {
    if (values.type === 'class-test' || editingTest) {
      const { startsAt, ...details } = values
      return startsAt && (!editingTest || startsAt !== savedStart)
        ? { ...details, startsAt: new Date(`${startsAt}:00+05:30`).toISOString() } : details
    }
    if (values.type === 'practice' || (assignment?.type && assignment.type !== 'file')) return values
    if (existing.length - removed.length + files.length > maxAttachments) {
      throw new Error('Keep up to five PDF attachments per homework.')
    }
    const payload = new FormData()
    for (const [key, value] of Object.entries(values)) payload.append(key, value)
    if (removed.length) payload.append('removeAttachmentIds', JSON.stringify(removed))
    for (const file of files) {
      const error = attachmentError(file)
      if (error) throw new Error(error)
      payload.append('attachments', file.type ? file : new File([file], file.name, { type: 'application/pdf' }))
    }
    return payload
  }

  const { register, control, setValue, getValues, subscribe, trigger, submit, formState: { errors, isSubmitting } } = useSaveForm({
    schema: editingTest ? editTestSchema : assignment ? editSchema : createSchema,
    defaults: {
      className: testGroups.find(({ id }) => id === initialGroupId)?.label ?? '',
      batchId: assignment ? '' : initialBatchId ?? '', lessonPlanId: lesson?._id ?? '',
      title: assignment?.title ?? '', dueDate: assignment?.dueDate ?? '',
      instructions: assignment ? assignment.instructions ?? '' : classTests ? defaultTestInstructions : '',
      type: assignment?.type ?? (classTests ? 'class-test' : 'file'), questions: [], startsAt: savedStart, durationMinutes: 30,
      ...draft?.values,
    },
    path: `${path}/homework${assignment ? `/${assignment._id}` : ''}`,
    method: assignment ? 'patch' : 'post', payload: homeworkPayload, timeout: 90000,
    onSaved: (saved) => onSaved(saved, rooms?.data?.find(({ _id }) => _id === saved.batchId)),
    message: classTests ? assignment ? 'Class test updated.' : 'Class test scheduled.'
      : assignment ? 'Homework updated.' : 'Homework published.',
  })
  useTestDraft(draftKey, step, getValues, subscribe)
  const [batchId, selectedPlanId, type, title, dueDate] = useWatch({ control, name: ['batchId', 'lessonPlanId', 'type', 'title', 'dueDate'] })
  const [testClass, startsAt, durationMinutes] = useWatch({ control, name: ['className', 'startsAt', 'durationMinutes'] })
  const isClassTest = type === 'class-test'
  const hasQuestions = type !== 'file'
  const choosingLesson = !assignment && !lesson && !isClassTest && availableRooms.length > 0
  const plans = useResource(choosingLesson
    ? `${path}/homework/lessons?batchIds=${availableRooms.map(({ _id }) => _id).join(',')}`
    : null)
  const selected = assignment ?? lesson ?? plans.data?.find(({ _id }) => _id === selectedPlanId)
  const canComplete = Boolean(isClassTest ? assignment || testGroups.some(({ label }) => label === testClass) : selected)
  const assignedHomework = useCatalog(!assignment && !isClassTest && batchId && selected
    ? `${path}/homework?batchId=${batchId}&lessonPlanId=${selected._id}`
    : null)
  const planOptions = [
    { value: '', label: 'Select a lesson plan' },
    ...(plans.data ?? []).map((plan) => ({ value: plan._id, label: `${plan.title} · ${plan.date} ${plan.startTime}` })),
  ]

  const useSteps = !assignment
  const steps = classTests ? classTestSteps : homeworkSteps
  const scheduling = classTests && !assignment
  const showPublishFooter = useSteps && !lesson
  const resource = assignment || lesson ? {} : rooms
  const hasForm = Boolean(assignment || lesson || (classTests ? testGroups.length : availableGroups.length))
  const previewing = scheduling && step === steps.length - 1
  const hasNext = useSteps && step < steps.length - 1
  const publish = <PrimaryButton type="submit" disabled={excelBusy || !canComplete || !hasForm || resource.loading || Boolean(resource.error)}
    loading={isSubmitting} loadingLabel="Saving…">
    {hasNext ? <>{scheduling && step === 2 ? 'Preview test' : 'Next'} <ArrowRight size={18} aria-hidden="true" /></>
      : assignment ? 'Save changes' : isClassTest ? 'Schedule class test' : 'Publish homework'}
  </PrimaryButton>

  function showStep(next) {
    if (onStep) onStep(next)
    else setLocalStep(next)
    const dialog = heading.current?.closest('dialog')
    if (dialog) dialog.scrollTop = 0
    else window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }

  const back = useSteps && step > firstStep
  const cancel = <Action quiet disabled={isSubmitting} onClick={back ? () => showStep(step - 1) : onCancel}>
    {back ? 'Back' : 'Cancel'}
  </Action>

  async function submitStep(event) {
    if (!useSteps) return submit(event)
    event.preventDefault()
    if (!canComplete || isSubmitting || excelBusy) return

    if (hasNext) {
      if (await trigger(steps[step].fields, { shouldFocus: true })) showStep(step + 1)
    } else if (await trigger(scheduling ? steps[1].fields : steps[1].fields.concat('instructions'))) {
      await submit(event)
    } else {
      showStep(1)
    }
  }

  return <form noValidate onSubmit={submitStep} className={`space-y-3 ${showPublishFooter ? 'pb-20' : ''}`}>
    <Resource resource={resource}>
      {hasForm ? <>
        {useSteps && <FormSteps steps={steps.slice(firstStep)} step={step - firstStep} heading={heading}
          label={scheduling ? 'Class test progress' : 'Homework progress'} />}
        <div hidden={useSteps && step !== 0}>
          {scheduling && <Panel>
            <Field label="Class" {...register('className')} disabled={isSubmitting} error={errors.className?.message}
              options={[{ value: '', label: 'Select a class' }, ...testGroups.map(({ label }) => ({ value: label, label }))]} />
          </Panel>}
          {!isClassTest && <Panel className="space-y-3">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <span className="grid size-9 place-items-center rounded-xl bg-primary-light text-primary-dark"><BookOpen size={18} aria-hidden="true" /></span>
              {assignment || lesson ? 'Lesson information' : 'Class and lesson'}
            </h2>
            {!assignment && !lesson && <div>
              <Field id="homework-class" label="Class" value={selectedGroupId} disabled={isSubmitting}
                onChange={(event) => {
                  setSelectedGroupId(event.target.value)
                  setValue('batchId', '')
                  setValue('lessonPlanId', '')
                }}
                options={[{ value: '', label: 'Select a class' }, ...availableGroups.map(({ id, label }) => ({
                  value: id, label: id.startsWith('class:') ? label : id === 'special' ? 'Special classes' : 'Other classes',
                }))]} />
            </div>}
            {choosingLesson && <div className="border-t border-border pt-3">
              {plans.loading ? <p role="status" className="text-sm text-secondary">Loading lessons…</p>
                : <Resource resource={plans}>
                  {plans.data?.length ? <Field label="Lesson plan" {...register('lessonPlanId', {
                    onChange: (event) => setValue('batchId', plans.data.find((plan) => plan._id === event.target.value)?.batchId ?? ''),
                  })}
                    disabled={isSubmitting} options={planOptions} error={errors.lessonPlanId?.message} />
                    : <p className="text-sm text-secondary">Add a lesson plan for this class before assigning homework.</p>}
                </Resource>}
            </div>}
            {selected && !isClassTest && <>
              <dl aria-live="polite" className="grid grid-cols-2 gap-3 rounded-xl bg-primary-light p-3 text-sm">
                {lesson && <div className="col-span-2 min-w-0">
                  <dt className="text-xs font-semibold text-primary-dark">Lesson plan</dt>
                  <dd className="mt-1 font-semibold wrap-anywhere">{lesson.title}</dd>
                </div>}
                <div className="min-w-0"><dt className="text-xs font-semibold text-primary-dark">Chapter</dt>
                  <dd className="mt-1 wrap-anywhere">{selected.chapter}</dd></div>
                <div className="min-w-0"><dt className="text-xs font-semibold text-primary-dark">Topic</dt>
                  <dd className="mt-1 wrap-anywhere">{selected.topic}</dd></div>
              </dl>
            </>}
          </Panel>}
        </div>
        <div hidden={useSteps && step !== 1}>
          {canComplete && <Panel className="space-y-3">
            {!useSteps && <h2 className="flex items-center gap-2 text-base font-bold">
              <span className="grid size-9 place-items-center rounded-xl bg-primary-light text-primary-dark"><ClipboardCheck size={18} aria-hidden="true" /></span>
              {isClassTest ? 'Test details' : 'Homework details'}
            </h2>}
            <Field label={isClassTest ? 'Test title' : 'Homework title'}
              placeholder={isClassTest ? 'e.g. English Grammar - Tenses' : undefined} {...register('title')} error={errors.title?.message} />
            {isClassTest && !assignment && <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Chapter (optional)" maxLength={120} {...register('chapter')} error={errors.chapter?.message} />
              <Field label="Topic (optional)" maxLength={120} {...register('topic')} error={errors.topic?.message} />
              <p className="text-xs text-secondary sm:col-span-2">Use the same names as the lesson so students can track results by topic.</p>
            </div>}
            <Field label={assignment || hasQuestions ? 'Instructions (optional)' : 'Instructions'} multiline rows={isClassTest ? 7 : 4} maxLength={5000}
              placeholder={isClassTest ? 'Add instructions for students before they start the test' : undefined}
              {...register('instructions')} error={errors.instructions?.message} />
            {isClassTest ? assignment && !canReschedule ? <p className="text-sm text-secondary">{testSchedule(assignment)}</p>
              : <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <Field label="Scheduled start (IST)" type="datetime-local" aria-describedby="test-start-hint"
                    {...register('startsAt')} error={errors.startsAt?.message} />
                  <p id="test-start-hint" className="mt-1 text-xs text-secondary">Choose a future date and time in India Standard Time.</p>
                </div>
                {!assignment && <Field label="Duration (minutes)" type="number" placeholder="e.g. 30" min={1} max={360}
                  {...register('durationMinutes', { valueAsNumber: true })} error={errors.durationMinutes?.message} />}
              </div> : <Field label="Due date (optional)" type="date" {...register('dueDate')} error={errors.dueDate?.message} />}
          </Panel>}
        </div>
        {canComplete && useSteps && !scheduling && <div hidden={step !== 2}>
          <Panel className="space-y-3">
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Homework type</legend>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { value: 'file', label: 'File upload', Icon: FileText },
                  { value: 'practice', label: 'Practice test', Icon: ListChecks },
                ].map(({ value, label, Icon }) => <label key={value}
                  className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-sm font-semibold focus-within:ring-2 focus-within:ring-primary has-[:checked]:border-primary has-[:checked]:bg-primary-light has-[:checked]:text-primary-dark">
                  <input type="radio" value={value} checked={type === value} disabled={isSubmitting} className="sr-only"
                    {...register('type', { onChange: () => {
                      setFiles([])
                      setValue('questions', [])
                    } })} />
                  <Icon size={17} className="shrink-0" aria-hidden="true" /> {label}
                </label>)}
              </div>
            </fieldset>
            {assignedHomework.error && <Resource resource={assignedHomework} />}
            {!assignment && Boolean(assignedHomework.data?.length) && <details className="rounded-xl border border-border px-3 py-2">
              <summary className="cursor-pointer text-sm font-semibold">Homework already assigned ({assignedHomework.data.length})</summary>
              <ul className="mt-2 divide-y divide-border text-sm">
                {assignedHomework.data.map((homework) => <li key={homework._id} className="py-2">
                  <p className="font-semibold wrap-anywhere">{homework.title}</p>
                  <p className="text-xs text-secondary">
                    {homework.type === 'practice' ? 'Practice test' : 'File upload'} ·{' '}
                    {homework.dueDate ? <>Due <LessonDate value={homework.dueDate} /></> : 'No due date'}
                  </p>
                </li>)}
              </ul>
            </details>}
          </Panel>
        </div>}
        {canComplete && (useSteps || !hasQuestions) &&
          <div hidden={useSteps && step < steps.length - (scheduling ? 2 : 1)} className="space-y-3">
            {useSteps && <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-4 shadow-sm">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary-light text-primary-dark">
                {hasQuestions ? <ListChecks size={21} aria-hidden="true" /> : <FileText size={21} aria-hidden="true" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold wrap-anywhere">{title}</p>
                <p className="mt-0.5 text-sm text-secondary wrap-anywhere">{scheduling ? testClass : selected.title}</p>
                {scheduling && step >= 2 && startsAt && <p className="mt-1 text-sm text-secondary">
                  {testSchedule({ startsAt: startsAt + ':00+05:30', durationMinutes })}
                </p>}
              </div>
              {dueDate && <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-light px-2.5 py-1 text-xs font-semibold text-primary-dark">
                <CalendarDays size={14} aria-hidden="true" /> Due <LessonDate value={dueDate} />
              </span>}
            </div>}
            {scheduling && <div hidden={previewing}>
              <Panel>
                <ClassTestQuestions control={control} setValue={setValue} register={register} errors={errors} busy={excelBusy} setBusy={setExcelBusy} />
              </Panel>
            </div>}
            {previewing && <ClassTestPreview questions={getValues('questions')} instructions={getValues('instructions')} />}
            {!assignment && type === 'practice' && <PracticeQuestionFields control={control} register={register}
              errors={errors} lessonQuestions={selected.questions} />}
            {!hasQuestions && <HomeworkAttachmentFields existing={existing} removed={removed} setRemoved={setRemoved}
              files={files} setFiles={setFiles} saving={isSubmitting} />}
          </div>}
        {errors.root && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errors.root.message}</p>}
        {!showPublishFooter && <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          {publish}
          {!assignment && cancel}
        </div>}
      </> : <Panel>
        <p className="text-sm text-secondary">{classTests ? 'Create an active regular class before scheduling a test.'
          : 'Create an active class and a lesson plan before adding homework.'}</p>
        {!showPublishFooter && <Action quiet onClick={onCancel}>{classTests ? 'Back to class tests' : 'Back to homework'}</Action>}
      </Panel>}
    </Resource>
    {showPublishFooter && (hasForm || !scheduling) && <footer className={scheduling && !back ? 'org-form-footer' : 'org-form-footer grid-cols-[auto_1fr] gap-3'}>
      {(!scheduling || back) && cancel}
      {publish}
    </footer>}
  </form>
}

function HomeworkCardActions({ title, disabled, onEdit, onDelete }) {
  function choose(event, action) {
    const menu = event.currentTarget.closest('details')
    menu.open = false
    menu.querySelector('summary').focus()
    action()
  }

  return <details className="absolute top-1 right-[3px] open:z-10" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
  }} onKeyDown={(event) => {
    if (event.key === 'Escape' && event.currentTarget.open) {
      event.preventDefault()
      event.currentTarget.open = false
      event.currentTarget.querySelector('summary').focus()
    }
  }}>
    <summary aria-label={`Actions for ${title}`}
      className="org-icon-button list-none focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
      <EllipsisVertical size={20} aria-hidden="true" />
    </summary>
    <div className="absolute top-full right-0 w-32 rounded-xl border border-border bg-white p-1 shadow-lg">
      <button type="button" disabled={disabled} className="org-menu-action w-full text-left disabled:opacity-60"
        onClick={(event) => choose(event, onEdit)}><Pencil size={16} aria-hidden="true" /> Edit</button>
      <button type="button" disabled={disabled} className="org-menu-action w-full text-left text-red-700! disabled:opacity-60"
        onClick={(event) => choose(event, onDelete)}><Trash2 size={16} aria-hidden="true" /> Delete</button>
    </div>
  </details>
}

function HomeworkDetails({ assignment, path }) {
  const isClassTest = assignment.type === 'class-test'
  return <div className="space-y-3">
    <Panel className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="min-w-0 text-xl font-bold leading-tight wrap-anywhere">{assignment.title}</h2>
        <p className="inline-flex items-center gap-1.5 rounded-full bg-primary-light px-3 py-1.5 text-xs font-semibold text-primary-dark">
          <CalendarDays size={16} aria-hidden="true" />
          {isClassTest ? testSchedule(assignment) : assignment.dueDate ? <>Due <LessonDate value={assignment.dueDate} /></> : 'No due date'}
        </p>
      </div>
      {!isClassTest && <dl className="grid grid-cols-2 gap-3 rounded-xl bg-background p-3 text-sm">
        <div className="col-span-2 min-w-0">
          <dt className="text-xs font-semibold text-secondary">Lesson plan</dt>
          <dd className="mt-1 wrap-anywhere">{assignment.lessonTitle}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-semibold text-secondary">Chapter</dt>
          <dd className="mt-1 wrap-anywhere">{assignment.chapter}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-semibold text-secondary">Topic</dt>
          <dd className="mt-1 wrap-anywhere">{assignment.topic}</dd>
        </div>
      </dl>}
    </Panel>
    {assignment.instructions && <Panel className="space-y-2">
      <h3 className="font-bold">Instructions</h3>
      <p className="text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">{assignment.instructions}</p>
    </Panel>}
    <TeacherHomeworkReview assignment={assignment} path={path} />
  </div>
}

export default function Homework({ path, onChanged, onBack, classTests = false, initiallyAdding = false, onCloseAdd, backToLabel = 'Back to home' }) {
  const teacherId = useSelector(({ auth }) => auth.user?._id ?? auth.user?.id)
  const draftKey = classTests && teacherId ? 'lms-class-test:' + teacherId + ':' + path : null
  const [editor, setEditor] = useState(() => {
    const draft = readTestDraft(draftKey)
    return draft || initiallyAdding ? { draft } : null
  })
  const [editorStep, setEditorStep] = useState(() => editor?.draft?.step ?? 0)
  const [deleting, setDeleting] = useState(null)
  const [selectedClass, setSelectedClass] = useState(null)
  const [classroom, setClassroom] = useState(null)
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState(null)
  const kind = classTests ? 'class-test' : 'homework'
  const rooms = useCatalog(`${path}/homework/classes?kind=${kind}`, { revalidate: true })
  const groups = groupHomeworkRooms(rooms.data ?? []).filter(group => !classTests || group.id.startsWith('class:'))
  const classRooms = groups.find(({ id }) => id === selectedClass?.id)?.rooms ?? []
  const listing = classTests ? selectedClass : classroom
  const assignments = useResource(listing ? assignmentPath(classTests ? listing.label : listing._id, page) : null, { revalidate: true })
  const selected = assignments.data?.items.find(({ _id }) => _id === selectedId)
  const itemLabel = classTests ? 'class test' : 'homework'
  const listLabel = classTests ? 'Class Tests' : 'Homework'
  const addLabel = classTests ? 'Create class test' : 'Add homework'
  const countLabel = classTests ? 'class test' : 'assignment'
  const heading = editor ? editor._id ? `Edit ${itemLabel}` : addLabel
    : selectedId ? classTests ? 'Class test details' : 'Homework details' : classroom?.name ?? selectedClass?.label ?? listLabel
  const wizard = editor && !editor._id
  const backLabel = wizard && editorStep > 0 ? 'Back to previous step' : editor && selectedId ? `Back to ${itemLabel} details`
    : selectedId ? classTests ? 'Back to class tests' : 'Back to room assignments'
      : classTests && selectedClass && !editor ? 'Back to classes'
      : classroom ? 'Back to class rooms'
      : selectedClass || editor ? `Back to ${listLabel.toLowerCase()}` : backToLabel

  function assignmentPath(target, pageNumber = 1) {
    const filter = classTests ? 'className' : 'batchId'
    return `${path}/homework?kind=${kind}&${filter}=${encodeURIComponent(target)}&page=${pageNumber}`
  }

  function preload(url) {
    request(url).catch(() => {})
  }

  function closeEditor() {
    if (wizard) clearTestDraft(draftKey)
    setEditorStep(0)
    if (initiallyAdding && !listing) onCloseAdd()
    else setEditor(null)
  }

  function goBack() {
    if (wizard && editorStep > 0) setEditorStep(editorStep - 1)
    else if (editor) closeEditor()
    else if (selectedId) setSelectedId(null)
    else if (classroom) setClassroom(null)
    else if (selectedClass) setSelectedClass(null)
    else if (initiallyAdding) onCloseAdd()
    else onBack()
    window.scrollTo(0, 0)
  }

  function openAssignment(id) {
    setSelectedId(id)
    window.scrollTo(0, 0)
  }

  function openRoom(batch) {
    setSelectedClass(homeworkRoomGroup(batch))
    setClassroom(batch)
    setPage(1)
    window.scrollTo(0, 0)
  }

  function saveAssignment(assignment, batch) {
    if (wizard) clearTestDraft(draftKey)
    if (!editor._id) {
      if (classTests) {
        const label = assignment.testClassName ?? batch?.className
        setSelectedClass({ id: `class:${label}`, label })
        setPage(1)
      } else openRoom(batch ?? { _id: assignment.batchId, name: 'Class homework', status: 'ACTIVE' })
      rooms.retry()
    }
    openAssignment(assignment._id)
    assignments.retry()
    setEditorStep(0)
    setEditor(null)
    onChanged()
  }

  async function deleteHomework(assignment) {
    if (!window.confirm(`Delete “${assignment.title}”? It will be removed from the student portal.`)) return
    setDeleting(assignment._id)
    try {
      await request(`${path}/homework/${assignment._id}`, { method: 'delete' })
      setPage(1)
      setSelectedId(null)
      assignments.retry()
      rooms.retry()
      onChanged()
      toast.success(classTests ? 'Class test deleted.' : 'Homework deleted.')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setDeleting(null)
    }
  }

  return <section aria-labelledby="homework-title" className="space-y-3">
    <header className="org-workspace-bar sticky top-0 z-20 flex items-center gap-2 border-b border-border">
      <button type="button" className="org-icon-button org-back-button shrink-0"
        aria-label={backLabel}
        onClick={goBack}><ArrowLeft size={23} aria-hidden="true" /></button>
      <h1 id="homework-title" className="min-w-0 flex-1 font-bold wrap-anywhere">{heading}</h1>
      {!editor && !selectedId && (!classroom || classroom.status === 'ACTIVE') && <Action aria-label={addLabel} onClick={() => setEditor({})}>
        <Plus size={classTests ? 21 : 17} aria-hidden="true" /> {!classTests && 'Add Homework'}
      </Action>}
    </header>
    {editor ? <HomeworkForm key={editor._id ?? 'new'} path={path} assignment={editor._id ? editor : undefined}
      draftKey={wizard ? draftKey : null} draft={editor.draft}
      classTests={classTests} initialBatchId={classroom?._id} initialGroupId={selectedClass?.id} rooms={rooms}
      step={editorStep} onStep={setEditorStep} onCancel={closeEditor} onSaved={saveAssignment} /> : listing ? <>
      <Resource resource={assignments}>
        {selectedId ? selected ? <HomeworkDetails assignment={selected} path={`${path}/homework/${selected._id}`} />
          : <Panel><p className="text-sm text-secondary">This {itemLabel} is no longer available.</p></Panel>
          : assignments.data?.items.length ? <ul aria-label={listLabel} className="space-y-2">
            {assignments.data.items.map((assignment) => {
              const isTest = assignment.type === 'class-test'
              const practice = assignment.type === 'practice'
              const Icon = isTest || practice ? ListChecks : FileText
              const reviewPath = `${path}/homework/${assignment._id}/submissions?page=1`
              return <li key={assignment._id} className="relative rounded-2xl border border-border bg-surface shadow-sm">
                <button type="button" onClick={() => openAssignment(assignment._id)} onFocus={() => preload(reviewPath)}
                  onPointerEnter={(event) => { if (event.pointerType === 'mouse') preload(reviewPath) }}
                  className="block w-full rounded-2xl p-3 text-left hover:bg-primary-light/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:p-4">
                  <span className="flex items-start gap-3 pr-9">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-light text-primary-dark">
                      <Icon size={19} aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <strong className="block text-sm font-bold wrap-anywhere sm:text-base">{assignment.title}</strong>
                      <span className="mt-0.5 block text-xs text-secondary wrap-anywhere">
                        {isTest ? 'Class test' : [assignment.chapter, assignment.topic].filter(Boolean).join(' · ') || (practice ? 'Practice test' : 'File homework')}
                      </span>
                    </span>
                  </span>
                  <span className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-secondary">
                      <CalendarDays size={15} aria-hidden="true" />
                      {isTest ? testSchedule(assignment)
                        : assignment.dueDate ? <>Due <LessonDate value={assignment.dueDate} /></> : 'No due date'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-light px-2.5 py-1 font-semibold text-primary-dark">
                      <ClipboardCheck size={15} aria-hidden="true" />
                      {assignment.submissionCount ?? 0} {assignment.submissionCount === 1 ? 'submission' : 'submissions'}
                    </span>
                  </span>
                </button>
                <HomeworkCardActions title={assignment.title} disabled={Boolean(deleting)}
                  onEdit={() => setEditor(assignment)} onDelete={() => deleteHomework(assignment)} />
              </li>
            })}
          </ul> : <Panel><p className="text-sm text-secondary">{classTests ? 'No class tests scheduled yet.' : 'No homework published yet.'}</p></Panel>}
      </Resource>
      {!selectedId && <Pagination list={{ data: assignments.data, page, setPage }} />}
    </> : <Resource resource={rooms}>
      {selectedClass ? classRooms.length ? <ul aria-label={`Rooms in ${selectedClass.label}`} className="space-y-2">
        {classRooms.map((room) => <li key={room._id} className="rounded-2xl border border-border bg-surface shadow-sm">
          <button type="button" onClick={() => openRoom(room)} onFocus={() => preload(assignmentPath(room._id))}
            onPointerEnter={(event) => { if (event.pointerType === 'mouse') preload(assignmentPath(room._id)) }}
            className="flex min-h-16 w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-primary-light/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-light text-primary-dark"><FileText size={18} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold wrap-anywhere">{room.name}</span>
              <span className="mt-0.5 block text-xs text-secondary">
                {room.activeHomework} {countLabel}{room.activeHomework === 1 ? '' : 's'}
              </span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-secondary" aria-hidden="true" />
          </button>
        </li>)}
      </ul> : <Panel><p className="text-sm text-secondary">No rooms are available for this class.</p></Panel>
      : groups.length ? <ul aria-label="Classes" className="space-y-2">
        {groups.map((group) => <li key={group.id} className="rounded-2xl border border-border bg-surface shadow-sm">
          <button type="button" onClick={() => { setSelectedClass(group); setPage(1); window.scrollTo(0, 0) }}
            className="flex min-h-16 w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left hover:bg-primary-light/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-light text-primary-dark"><BookOpen size={18} aria-hidden="true" /></span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold wrap-anywhere">{group.label}</span>
              <span className="mt-0.5 block text-xs text-secondary">{classTests ? 'View class tests' : `${group.rooms.length} ${group.rooms.length === 1 ? 'room' : 'rooms'}`}</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-secondary" aria-hidden="true" />
          </button>
        </li>)}
      </ul> : <Panel><p className="text-sm text-secondary">No classes available.</p></Panel>}
    </Resource>}
  </section>
}
