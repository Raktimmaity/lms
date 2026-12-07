import { useState } from 'react'
import { useWatch } from 'react-hook-form'
import toast from 'react-hot-toast'
import { z } from 'zod'
import { Field } from '../../components/admin/fields.jsx'
import { useSaveForm } from '../../components/admin/forms.js'
import { recordsFor } from '../../components/admin/options.js'
import { Action, Pagination, Panel, Resource } from '../../components/admin/ui.jsx'
import HomeworkSummary from '../../components/common/HomeworkSummary.jsx'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { useCatalog, useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'
import TeacherHomeworkReview from './TeacherHomeworkReview.jsx'

const schema = z.object({
  batchId: z.string().min(1, 'Choose a class.'),
  lessonPlanId: z.string().min(1, 'Choose a lesson plan.'),
  title: z.string().trim().min(1, 'Enter a homework title.').max(120),
  instructions: z.string().trim().min(1, 'Enter the homework instructions.').max(5000),
  dueDate: z.union([z.iso.date('Choose a valid due date.'), z.literal('')]),
})
const editSchema = schema.omit({ batchId: true, lessonPlanId: true })
const maxAttachments = 5

function HomeworkForm({ path, assignment, onSaved, onCancel }) {
  const classes = useCatalog(assignment ? null : `${path}/class-options`)
  const [files, setFiles] = useState([])
  const [removed, setRemoved] = useState([])
  const existing = assignment?.attachments ?? []

  function homeworkPayload(values) {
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
    schema: assignment ? editSchema : schema,
    defaults: { batchId: '', lessonPlanId: '', title: assignment?.title ?? '', instructions: assignment?.instructions ?? '', dueDate: assignment?.dueDate ?? '' },
    path: `${path}/homework${assignment ? `/${assignment._id}` : ''}`,
    method: assignment ? 'patch' : 'post', payload: homeworkPayload, timeout: 90000,
    onSaved, message: assignment ? 'Homework updated.' : 'Homework published.',
  })
  const batchId = useWatch({ control, name: 'batchId' })
  const selectedPlanId = useWatch({ control, name: 'lessonPlanId' })
  const plans = useResource(batchId ? `${path}/batches/${batchId}/lesson-plans` : null)
  const selected = assignment ?? plans.data?.find(({ _id }) => _id === selectedPlanId)
  const planOptions = [
    { value: '', label: 'Select a lesson plan' },
    ...(plans.data ?? []).map((plan) => ({ value: plan._id, label: `${plan.title} · ${plan.date} ${plan.startTime}` })),
  ]

  return <Resource resource={classes}>
    <Panel>
      {assignment || classes.data?.length ? <form noValidate onSubmit={submit} className="space-y-3">
        {!assignment && <Field label="Class" {...register('batchId', { onChange: () => setValue('lessonPlanId', '') })}
          options={recordsFor(classes.data, 'Select a class')} error={errors.batchId?.message} />}
        {batchId && <Resource resource={plans}>
          {plans.data?.length ? <Field label="Lesson plan" {...register('lessonPlanId')}
            options={planOptions} error={errors.lessonPlanId?.message} />
            : <p className="text-sm text-secondary">Add a lesson plan for this class before assigning homework.</p>}
        </Resource>}
        {selected && <>
          <div aria-live="polite" className="space-y-1 rounded-xl bg-primary-light p-3 text-sm">
            <p className="wrap-anywhere"><strong>Chapter</strong> {selected.chapter}</p>
            <p className="wrap-anywhere"><strong>Topic</strong> {selected.topic}</p>
          </div>
          <Field label="Homework title" {...register('title')} error={errors.title?.message} />
          <Field label="Instructions" multiline rows={4} {...register('instructions')} error={errors.instructions?.message} />
          <Field label="Due date (optional)" type="date" {...register('dueDate')} error={errors.dueDate?.message} />
          {existing.length > 0 && <fieldset className="space-y-1">
            <legend className="text-sm font-semibold">Current attachments</legend>
            {existing.map((file) => <label key={file._id} className="flex min-h-11 items-center gap-2 text-sm wrap-anywhere">
              <input type="checkbox" checked={removed.includes(file._id)} disabled={isSubmitting}
                onChange={(event) => setRemoved((current) => event.target.checked
                  ? [...current, file._id] : current.filter((id) => id !== file._id))} />
              <span>Remove {file.name}</span>
            </label>)}
          </fieldset>}
          <label className="block text-sm font-semibold">
            {assignment ? 'Add PDFs' : 'Attach PDFs (optional)'}
            <input type="file" accept=".pdf,application/pdf" multiple disabled={isSubmitting}
              className="mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-border p-2 text-sm"
              onChange={(event) => setFiles(Array.from(event.target.files ?? []))} />
          </label>
          <p className="text-xs text-secondary">Up to five PDFs, 8 MB each.</p>
        </>}
        {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
        <div className="flex flex-wrap gap-2">
          <div className="min-w-32"><PrimaryButton type="submit" disabled={!selected} loading={isSubmitting} loadingLabel="Saving…">{assignment ? 'Save changes' : 'Publish homework'}</PrimaryButton></div>
          <Action quiet disabled={isSubmitting} onClick={onCancel}>Cancel</Action>
        </div>
      </form> : <>
        <p className="mb-3 text-sm text-secondary">Create an active class and a lesson plan before adding homework.</p>
        <Action quiet onClick={onCancel}>Back to homework</Action>
      </>}
    </Panel>
  </Resource>
}

export default function Homework({ path, onChanged }) {
  const [editor, setEditor] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [page, setPage] = useState(1)
  const [expanded, setExpanded] = useState(null)
  const assignments = useResource(`${path}/homework?page=${page}`)

  async function deleteHomework(assignment) {
    if (!window.confirm(`Delete “${assignment.title}”? It will be removed from the student portal.`)) return
    setDeleting(assignment._id)
    try {
      await request(`${path}/homework/${assignment._id}`, { method: 'delete' })
      setPage(1)
      setExpanded(null)
      assignments.retry()
      onChanged()
      toast.success('Homework deleted.')
    } catch (error) {
      toast.error(error.message)
    } finally {
      setDeleting(null)
    }
  }

  return <section aria-labelledby="homework-title" className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
      <h1 id="homework-title" className="text-xl font-bold">{editor?._id ? 'Edit homework' : editor ? 'Add homework' : 'Homework'}</h1>
      {!editor && <Action onClick={() => setEditor({})}>Add homework</Action>}
    </div>
    {editor ? <HomeworkForm key={editor._id ?? 'new'} path={path} assignment={editor._id ? editor : undefined}
      onCancel={() => setEditor(null)} onSaved={(assignment) => {
      if (!editor._id) setPage(1)
      setExpanded(assignment._id)
      assignments.retry()
      setEditor(null)
      onChanged()
    }} /> : <>
      <Resource resource={assignments}>
        {assignments.data?.items.length ? <ul className="space-y-2">
          {assignments.data.items.map((assignment) => <li className="org-class-list p-3" key={assignment._id}>
            <HomeworkSummary assignment={assignment} className={assignment.batchId?.name} />
            <div className="mt-2 flex flex-wrap gap-2">
              <Action quiet onClick={() => setExpanded((current) => current === assignment._id ? null : assignment._id)}
                aria-expanded={expanded === assignment._id}>Files and submissions</Action>
              <Action quiet disabled={Boolean(deleting)} onClick={() => setEditor(assignment)}>Edit</Action>
              <Action quiet disabled={Boolean(deleting)} onClick={() => deleteHomework(assignment)}>Delete</Action>
            </div>
            {expanded === assignment._id && <TeacherHomeworkReview assignment={assignment}
              path={`${path}/homework/${assignment._id}`} onUploaded={assignments.retry} />}
          </li>)}
        </ul> : <Panel><p className="text-sm text-secondary">No homework published yet.</p></Panel>}
      </Resource>
      <Pagination list={{ data: assignments.data, page, setPage }} />
    </>}
  </section>
}
