import { useState } from 'react'
import toast from 'react-hot-toast'
import { Field } from '../../components/admin/fields.jsx'
import { Action, Panel, Resource } from '../../components/admin/ui.jsx'
import { studyFeedbackStatuses } from '../../components/common/studyFeedback.js'
import { useCatalog, useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'

const statusOptions = [
  { value: '', label: 'No status' },
  ...Object.entries(studyFeedbackStatuses).map(([value, { label }]) => ({ value, label })),
]

function ClassFeedbackForm({ path, onBack }) {
  const roster = useResource(path)
  const [saved, setSaved] = useState({})
  const [drafts, setDrafts] = useState({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const students = roster.data?.students ?? []
  const rows = students.map((student) => {
    const previous = saved[student._id] ?? student.studyFeedback
    const status = drafts[student._id]?.status ?? previous?.status ?? ''
    const note = drafts[student._id]?.note ?? previous?.note ?? ''
    const changes = {
      ...(status !== (previous?.status ?? '') && { status: status || null }),
      ...(note.trim() !== (previous?.note ?? '') && { note: note.trim() }),
    }
    return { ...student, status, note, changes }
  })
  const changed = rows.filter(({ changes }) => Object.keys(changes).length)
  const containsBlank = changed.some(({ status, note }) => !status && !note.trim())

  function change(id, field, value) {
    setDrafts((current) => ({ ...current, [id]: { ...current[id], [field]: value } }))
  }

  async function submit(event) {
    event.preventDefault()
    if (saving || !changed.length || containsBlank) return
    setSaving(true)
    setError('')
    let notified = 0
    try {
      for (let start = 0; start < changed.length; start += 15) {
        const entries = changed.slice(start, start + 15).map(({ _id, changes }) => ({ studentId: _id, ...changes }))
        const result = await request(path, { method: 'patch', data: { entries } })
        notified += result.notified
        setSaved((previous) => ({
          ...previous, ...Object.fromEntries(result.items.map(({ studentId, studyFeedback }) => [studentId, studyFeedback])),
        }))
        setDrafts((previous) => {
          const remaining = { ...previous }
          for (const { studentId } of entries) delete remaining[studentId]
          return remaining
        })
      }
      toast.success(notified ? `Feedback sent to ${notified} ${notified === 1 ? 'student' : 'students'}.` : 'Feedback is already up to date.')
    } catch (failure) {
      setError(notified ? `${notified} ${notified === 1 ? 'student was' : 'students were'} notified. ${failure.message}` : failure.message)
    } finally {
      setSaving(false)
    }
  }

  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      {roster.data && <h2 className="min-w-0 text-lg font-bold wrap-anywhere">{roster.data.className}</h2>}
      <Action quiet onClick={onBack} disabled={saving}>Change class</Action>
    </div>
    <Resource resource={roster}>
      {students.length ? <form onSubmit={submit} className="space-y-3">
        <div className="overflow-x-auto rounded-2xl border border-border bg-white shadow-sm">
          <table aria-label="Class feedback" className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-primary-light text-primary-dark">
              <tr>
                <th scope="col" className="w-1/4 px-3 py-3">Student</th>
                <th scope="col" className="px-3 py-3">Feedback</th>
                <th scope="col" className="w-44 px-3 py-3">Study status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map(({ _id, name, status, note }) => <tr key={_id} className="align-top">
                <th scope="row" className="px-3 py-4 font-semibold wrap-anywhere">{name}</th>
                <td className="px-3 py-3">
                  <textarea name={`feedback-note-${_id}`} aria-label={`Feedback for ${name}`} rows={2} maxLength={1000}
                    disabled={saving} value={note} onChange={(event) => change(_id, 'note', event.target.value)}
                    className="w-full rounded-xl border border-border bg-background px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-primary" />
                </td>
                <td className="px-3 py-3">
                  <select name={`feedback-status-${_id}`} aria-label={`Study status for ${name} (optional)`}
                    disabled={saving} value={status} onChange={(event) => change(_id, 'status', event.target.value)}
                    className="min-h-11 w-full rounded-xl border border-border bg-background px-2 text-base focus-visible:outline-2 focus-visible:outline-primary">
                    {statusOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>
        {(error || containsBlank) && <p role="alert" className="text-sm text-red-700">
          {error || 'Enter a note or choose a study status for each changed entry.'}
        </p>}
        <div className="grid sm:flex sm:justify-end">
          <Action type="submit" disabled={saving || !changed.length || containsBlank}>
            {saving ? 'Submitting…' : 'Submit feedback'}
          </Action>
        </div>
      </form> : <Panel><p className="text-sm text-secondary">No students are enrolled in this class.</p></Panel>}
    </Resource>
  </div>
}

export default function ClassFeedback({ path }) {
  const classes = useCatalog(`${path}/class-options`)
  const [selectedClass, setSelectedClass] = useState('')
  const [openedClass, setOpenedClass] = useState('')

  if (openedClass) return <ClassFeedbackForm key={openedClass} path={`${path}/batches/${openedClass}/study-feedback`}
    onBack={() => setOpenedClass('')} />

  return <Resource resource={classes}>
    <Panel>
      {classes.data?.length ? <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault()
        if (selectedClass) setOpenedClass(selectedClass)
      }}>
        <Field name="feedback-class" label="Class" required value={selectedClass}
          onChange={(event) => setSelectedClass(event.target.value)}
          options={[{ value: '', label: 'Choose a class' }, ...classes.data.map(({ _id, name }) => ({ value: _id, label: name }))]} />
        <Action type="submit" disabled={!selectedClass}>Next</Action>
      </form> : <p className="text-sm text-secondary">No active classes are available.</p>}
    </Panel>
  </Resource>
}
