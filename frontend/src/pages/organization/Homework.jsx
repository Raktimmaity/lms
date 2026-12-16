import { useState } from 'react'
import { ArrowLeft, CalendarDays, ClipboardCheck, EllipsisVertical, Pencil, Plus, Trash2, Undo2 } from 'lucide-react'
import { useWatch } from 'react-hook-form'
import toast from 'react-hot-toast'
import { z } from 'zod'
import { Field } from '../../components/admin/fields.jsx'
import { useSaveForm } from '../../components/admin/forms.js'
import { recordsFor } from '../../components/admin/options.js'
import { Action, Pagination, Panel, Resource } from '../../components/admin/ui.jsx'
import { testSchedule, testStartInput } from '../../components/common/classTest.js'
import FileTypeIcon from '../../components/common/FileTypeIcon.jsx'
import { LessonDate } from '../../components/common/LessonSummary.jsx'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { useCatalog, useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'
import ClassTestQuestions from './ClassTestQuestions.jsx'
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
  schema.omit({ lessonPlanId: true, dueDate: true }).extend({
    type: z.literal('class-test'),
    instructions: z.string().trim().max(5000),
    startsAt: testStart,
    durationMinutes: z.number().int().min(1).max(360),
    questions: classTestQuestionsSchema,
  }),
])
const maxAttachments = 5

export function HomeworkForm({ path, assignment, initialBatchId, lesson, classTests = false, onSaved, onCancel }) {
  const classes = useCatalog(assignment || lesson ? null : `${path}/class-options`)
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
      if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== 'application/pdf')) {
        throw new Error('Select PDF files for homework attachments.')
      }
      if (!file.size || file.size > 8 * 1024 * 1024) throw new Error('Each PDF must be non-empty and 8 MB or smaller.')
      payload.append('attachments', file.type ? file : new File([file], file.name, { type: 'application/pdf' }))
    }
    return payload
  }

  const { register, control, setValue, submit, formState: { errors, isSubmitting } } = useSaveForm({
    schema: editingTest ? editTestSchema : assignment ? editSchema : createSchema,
    defaults: {
      batchId: assignment ? '' : initialBatchId ?? '', lessonPlanId: lesson?._id ?? '',
      title: assignment?.title ?? '', instructions: assignment?.instructions ?? '', dueDate: assignment?.dueDate ?? '',
      type: assignment?.type ?? (classTests ? 'class-test' : 'file'), questions: [], startsAt: savedStart, durationMinutes: 30,
    },
    path: `${path}/homework${assignment ? `/${assignment._id}` : ''}`,
    method: assignment ? 'patch' : 'post', payload: homeworkPayload, timeout: 90000,
    onSaved: (saved) => onSaved(saved, classes.data?.find(({ _id }) => _id === saved.batchId)),
    message: classTests ? assignment ? 'Class test updated.' : 'Class test scheduled.'
      : assignment ? 'Homework updated.' : 'Homework published.',
  })
  const batchId = useWatch({ control, name: 'batchId' })
  const selectedPlanId = useWatch({ control, name: 'lessonPlanId' })
  const type = useWatch({ control, name: 'type' })
  const isClassTest = type === 'class-test'
  const hasQuestions = type !== 'file'
  const plans = useResource(batchId && !lesson && !isClassTest ? `${path}/batches/${batchId}/lesson-plans` : null)
  const selected = assignment ?? lesson ?? plans.data?.find(({ _id }) => _id === selectedPlanId)
  const canComplete = Boolean(isClassTest ? assignment || batchId : selected)
  const assignedHomework = useCatalog(!assignment && !isClassTest && batchId && selected
    ? `${path}/homework?batchId=${batchId}&lessonPlanId=${selected._id}`
    : null)
  const planOptions = [
    { value: '', label: 'Select a lesson plan' },
    ...(plans.data ?? []).map((plan) => ({ value: plan._id, label: `${plan.title} · ${plan.date} ${plan.startTime}` })),
  ]

  return <Resource resource={classes}>
    <Panel>
      {assignment || lesson || classes.data?.length ? <form noValidate onSubmit={submit} className={assignment ? 'space-y-5' : 'space-y-3'}>
        {!assignment && !lesson && <Field label="Class" {...register('batchId', { onChange: () => setValue('lessonPlanId', '') })}
          options={recordsFor(classes.data, 'Select a class')} error={errors.batchId?.message} />}
        {!assignment && !classTests && <Field label="Homework type" {...register('type', { onChange: () => {
          setFiles([])
          setValue('questions', [])
        } })} options={[
          { value: 'file', label: 'File upload' },
          { value: 'practice', label: 'Practice test' },
        ]} />}
        {batchId && !lesson && !isClassTest && <Resource resource={plans}>
          {plans.data?.length ? <Field label="Lesson plan" {...register('lessonPlanId')}
            options={planOptions} error={errors.lessonPlanId?.message} />
            : <p className="text-sm text-secondary">Add a lesson plan for this class before assigning homework.</p>}
        </Resource>}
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
          {!assignment && <section aria-label="Homework already assigned" aria-live="polite"
            className="space-y-2 rounded-xl border border-border p-3">
            <h2 className="text-sm font-semibold">Homework already assigned</h2>
            <Resource resource={assignedHomework}>
              {assignedHomework.data?.length ? <ul className="space-y-2">
                {assignedHomework.data.map((homework) => <li key={homework._id} className="rounded-lg bg-background p-2 text-sm">
                  <p className="font-semibold wrap-anywhere">{homework.title}</p>
                  <p className="text-xs text-secondary">
                    {homework.type === 'practice' ? 'Practice' : 'File upload'} ·{' '}
                    {homework.dueDate ? <>Due <LessonDate value={homework.dueDate} /></> : 'No due date'}
                  </p>
                </li>)}
              </ul> : <p className="text-sm text-secondary">No homework assigned to this lesson yet.</p>}
            </Resource>
          </section>}
        </>}
        {canComplete && <>
          <Field label={isClassTest ? 'Test title' : 'Homework title'} {...register('title')} error={errors.title?.message} />
          <Field label={assignment || hasQuestions ? 'Instructions (optional)' : 'Instructions'} multiline rows={4}
            {...register('instructions')} error={errors.instructions?.message} />
          {isClassTest ? assignment && !canReschedule ? <p className="text-sm text-secondary">{testSchedule(assignment)}</p>
            : <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Scheduled start (IST)" type="datetime-local" {...register('startsAt')} error={errors.startsAt?.message} />
              {!assignment && <Field label="Duration (minutes)" type="number" min={1} max={360}
                {...register('durationMinutes', { valueAsNumber: true })} error={errors.durationMinutes?.message} />}
            </div> : <Field label="Due date (optional)" type="date" {...register('dueDate')} error={errors.dueDate?.message} />}
          {!assignment && isClassTest && <ClassTestQuestions control={control} register={register} errors={errors} />}
          {!assignment && type === 'practice' && <PracticeQuestionFields control={control} register={register}
            errors={errors} lessonQuestions={selected.questions} />}
          {!hasQuestions && <fieldset className="space-y-2 rounded-xl border border-border p-3">
            <legend className="px-1 text-sm font-semibold">Attachments</legend>
            {existing.map((file) => {
              const markedForDeletion = removed.includes(file._id)
              return <div key={file._id} className="flex min-h-11 items-center gap-2 rounded-lg bg-background p-2 text-sm">
                <FileTypeIcon file={file} />
                <span className={`min-w-0 flex-1 wrap-anywhere ${markedForDeletion ? 'text-secondary line-through' : ''}`}>{file.name}</span>
                <button type="button" disabled={isSubmitting} aria-label={`${markedForDeletion ? 'Undo deletion of' : 'Delete'} ${file.name}`}
                  className={`grid size-11 shrink-0 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-current disabled:opacity-60 ${markedForDeletion ? 'text-primary-dark' : 'text-red-700 hover:text-red-900'}`}
                  onClick={() => setRemoved((current) => markedForDeletion
                    ? current.filter((id) => id !== file._id) : [...current, file._id])}>
                  {markedForDeletion ? <Undo2 size={18} aria-hidden="true" /> : <Trash2 size={18} aria-hidden="true" />}
                </button>
              </div>
            })}
            <label className="block text-sm font-semibold">
              {assignment ? 'Add PDFs' : 'Attach PDFs (optional)'}
              <input type="file" accept=".pdf,application/pdf" multiple disabled={isSubmitting}
                className="mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-border p-2 text-sm file:mr-2 file:rounded-md file:border-0 file:bg-primary-light file:px-2 file:py-1 file:font-semibold file:text-primary-dark"
                onChange={(event) => setFiles(Array.from(event.target.files ?? []))} />
            </label>
            <p className="text-xs text-secondary">Up to five PDFs, 8 MB each.</p>
          </fieldset>}
        </>}
        {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
        {assignment ? <PrimaryButton type="submit" loading={isSubmitting} loadingLabel="Saving…">Save Changes</PrimaryButton>
          : <div className="flex flex-wrap gap-2">
            <div className="min-w-32"><PrimaryButton type="submit" disabled={!canComplete} loading={isSubmitting} loadingLabel="Saving…">
              {isClassTest ? 'Schedule class test' : 'Publish homework'}
            </PrimaryButton></div>
            <Action quiet disabled={isSubmitting} onClick={onCancel}>Cancel</Action>
          </div>}
      </form> : <>
        <p className="mb-3 text-sm text-secondary">{classTests ? 'Create an active class before scheduling a test.'
          : 'Create an active class and a lesson plan before adding homework.'}</p>
        <Action quiet onClick={onCancel}>{classTests ? 'Back to class tests' : 'Back to homework'}</Action>
      </>}
    </Panel>
  </Resource>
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
  const [editor, setEditor] = useState(() => initiallyAdding ? {} : null)
  const [deleting, setDeleting] = useState(null)
  const [classPage, setClassPage] = useState(1)
  const [classroom, setClassroom] = useState(null)
  const [page, setPage] = useState(1)
  const [selectedId, setSelectedId] = useState(null)
  const kind = classTests ? 'class-test' : 'homework'
  const classes = useResource(`${path}/homework/classes?kind=${kind}&page=${classPage}`)
  const assignments = useResource(classroom ? `${path}/homework?kind=${kind}&batchId=${classroom._id}&page=${page}` : null)
  const selected = assignments.data?.items.find(({ _id }) => _id === selectedId)
  const itemLabel = classTests ? 'class test' : 'homework'
  const listLabel = classTests ? 'Class Tests' : 'Homework'
  const addLabel = classTests ? 'Create class test' : 'Add homework'
  const heading = editor ? editor._id ? `Edit ${itemLabel}` : addLabel
    : selectedId ? classTests ? 'Class test details' : 'Homework details' : classroom?.name ?? listLabel
  const backLabel = editor && selectedId ? `Back to ${itemLabel} details`
    : classroom || editor ? `Back to ${listLabel.toLowerCase()}` : backToLabel

  function closeEditor() {
    if (initiallyAdding && !classroom) onCloseAdd()
    else setEditor(null)
  }

  function goBack() {
    if (editor) closeEditor()
    else if (selectedId) setSelectedId(null)
    else if (classroom && initiallyAdding) onCloseAdd()
    else if (classroom) setClassroom(null)
    else onBack()
    window.scrollTo(0, 0)
  }

  function openAssignment(id) {
    setSelectedId(id)
    window.scrollTo(0, 0)
  }

  function openClass(batch) {
    setClassroom(batch)
    setPage(1)
    window.scrollTo(0, 0)
  }

  function saveAssignment(assignment, batch) {
    if (!editor._id) {
      openClass(batch ?? { _id: assignment.batchId, name: 'Class homework', status: 'ACTIVE' })
      classes.retry()
    }
    openAssignment(assignment._id)
    assignments.retry()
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
      classes.retry()
      onChanged()
      toast.success(classTests ? 'Class test deleted.' : 'Homework deleted.')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setDeleting(null)
    }
  }

  const hideFooter = editor ? Boolean(editor._id) : Boolean(selectedId)
  return <section aria-labelledby="homework-title" className="space-y-3" data-hide-org-footer={hideFooter ? '' : undefined}>
    <header className="org-workspace-bar flex items-center gap-2">
      <button type="button" className="org-icon-button org-back-button shrink-0"
        aria-label={backLabel}
        onClick={goBack}><ArrowLeft size={23} aria-hidden="true" /></button>
      <h1 id="homework-title" className="min-w-0 flex-1 font-bold wrap-anywhere">{heading}</h1>
      {!editor && !selectedId && (!classroom || classroom.status === 'ACTIVE') && <Action aria-label={addLabel} onClick={() => setEditor({})}>
        <Plus size={classTests ? 21 : 17} aria-hidden="true" /> {!classTests && 'Add Homework'}
      </Action>}
    </header>
    {editor ? <HomeworkForm key={editor._id ?? 'new'} path={path} assignment={editor._id ? editor : undefined}
      classTests={classTests} initialBatchId={classroom?._id} onCancel={closeEditor} onSaved={saveAssignment} /> : classroom ? <>
      <Resource resource={assignments}>
        {selectedId ? selected ? <HomeworkDetails assignment={selected} path={`${path}/homework/${selected._id}`} />
          : <Panel><p className="text-sm text-secondary">This {itemLabel} is no longer available.</p></Panel>
          : assignments.data?.items.length ? <ul aria-label={listLabel} className="space-y-2">
            {assignments.data.items.map((assignment) => <li key={assignment._id} className="org-class-list relative overflow-visible!">
              <button type="button" onClick={() => openAssignment(assignment._id)}
                className="block w-full space-y-3 rounded-[inherit] p-4 text-left hover:bg-primary-light/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
                <span className="block pr-8 font-bold text-primary-dark wrap-anywhere">{assignment.title}</span>
                {assignment.type === 'class-test' ? <span className="block text-sm font-semibold">Class test</span>
                  : <span className="grid gap-2 text-sm sm:grid-cols-2">
                  <span className="min-w-0 wrap-anywhere">
                    <span className="block text-xs font-semibold text-secondary">Chapter</span>
                    {assignment.chapter}
                  </span>
                  <span className="min-w-0 wrap-anywhere">
                    <span className="block text-xs font-semibold text-secondary">Topic</span>
                    {assignment.topic}
                  </span>
                </span>}
                <span className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-secondary">
                    <CalendarDays size={16} aria-hidden="true" />
                    {assignment.type === 'class-test' ? testSchedule(assignment)
                      : assignment.dueDate ? <>Due <LessonDate value={assignment.dueDate} /></> : 'No due date'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-light px-2.5 py-1 text-primary-dark">
                    <ClipboardCheck size={16} aria-hidden="true" />
                    {assignment.submissionCount ?? 0} {assignment.submissionCount === 1 ? 'submission' : 'submissions'}
                  </span>
                </span>
              </button>
              <HomeworkCardActions title={assignment.title} disabled={Boolean(deleting)}
                onEdit={() => setEditor(assignment)} onDelete={() => deleteHomework(assignment)} />
            </li>)}
          </ul> : <Panel><p className="text-sm text-secondary">{classTests ? 'No class tests scheduled yet.' : 'No homework published yet.'}</p></Panel>}
      </Resource>
      {!selectedId && <Pagination list={{ data: assignments.data, page, setPage }} />}
    </> : <>
      <Resource resource={classes}>
        {classes.data?.items.length ? <div className="org-class-list overflow-x-auto">
          <table aria-label={`Classes with ${listLabel.toLowerCase()} counts`} className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-border bg-primary-light text-primary-dark">
              <tr>
                <th scope="col" className="px-3 py-3">SL</th>
                <th scope="col" className="px-3 py-3">Class</th>
                <th scope="col" className="px-3 py-3 text-right">{classTests ? 'Class Tests' : 'Active Homework'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {classes.data.items.map((batch, index) => <tr key={batch._id}
                className="cursor-pointer hover:bg-primary-light/50" onClick={() => openClass(batch)}>
                <td className="px-3 py-2">{(classPage - 1) * classes.data.limit + index + 1}</td>
                <th scope="row" className="px-3">
                  <button type="button" className="block min-h-11 py-2 text-left font-semibold text-primary-dark wrap-anywhere">
                    {batch.name}
                  </button>
                </th>
                <td className="px-3 py-2 text-right tabular-nums">{batch.activeHomework}</td>
              </tr>)}
            </tbody>
          </table>
        </div> : <Panel><p className="text-sm text-secondary">No classes available.</p></Panel>}
      </Resource>
      <Pagination list={{ data: classes.data, page: classPage, setPage: setClassPage }} />
    </>}
  </section>
}
