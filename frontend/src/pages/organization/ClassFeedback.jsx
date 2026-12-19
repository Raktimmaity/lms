import { useState } from 'react'
import { ChevronDown, ChevronRight, UserRound } from 'lucide-react'
import toast from 'react-hot-toast'
import { Field } from '../../components/admin/fields.jsx'
import { Action, Panel, Resource } from '../../components/admin/ui.jsx'
import { profileInitials } from '../../components/common/profileInitials.js'
import { studyFeedbackStatuses } from '../../components/common/studyFeedback.js'
import { useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'

const statusOptions = [
  { value: '', label: 'No status' },
  ...Object.entries(studyFeedbackStatuses).map(([value, { label }]) => ({ value, label })),
]

function ClassFeedbackForm({ path, className, onBack }) {
  const roster = useResource(path, { revalidate: true })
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
      request(path).catch(() => {})
      toast.success(notified ? `Feedback sent to ${notified} ${notified === 1 ? 'student' : 'students'}.` : 'Feedback is already up to date.')
    } catch (failure) {
      setError(notified ? `${notified} ${notified === 1 ? 'student was' : 'students were'} notified. ${failure.message}` : failure.message)
    } finally {
      setSaving(false)
    }
  }

  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="min-w-0 text-lg font-bold wrap-anywhere">{roster.data?.className ?? className}</h2>
      <Action quiet onClick={onBack} disabled={saving}>Change class</Action>
    </div>
    <Resource resource={roster}>
      {students.length ? <form onSubmit={submit} className="space-y-3">
        <ul aria-label="Student feedback" className="divide-y divide-border rounded-2xl border border-border bg-surface shadow-sm">
          {rows.map(({ _id, name, status, note, changes }) => {
            const edited = Object.keys(changes).length > 0
            return <li key={_id}>
              <details open={students.length === 1 || undefined} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-xl px-3 py-2 hover:bg-primary-light focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-light text-xs font-bold text-primary-dark" aria-hidden="true">
                    {profileInitials(name) || <UserRound size={16} />}
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-semibold wrap-anywhere">{name}</span>
                  {edited && <span className="shrink-0 rounded-full bg-primary-light px-2 py-0.5 text-xs font-semibold text-primary-dark">Edited</span>}
                  <ChevronDown size={17} className="shrink-0 text-secondary group-open:rotate-180" aria-hidden="true" />
                </summary>
                <div className="space-y-3 border-t border-border px-3 py-3">
                  <Field id={`feedback-status-${_id}`} label="Study status" disabled={saving}
                    value={status} onChange={(event) => change(_id, 'status', event.target.value)} options={statusOptions} />
                  <Field id={`feedback-note-${_id}`} label="Feedback note" multiline rows={2} maxLength={1000}
                    disabled={saving} value={note} onChange={(event) => change(_id, 'note', event.target.value)} />
                </div>
              </details>
            </li>
          })}
        </ul>
        {(error || containsBlank) && <p role="alert" className="text-sm text-red-700">
          {error || 'Enter a note or choose a study status for each changed entry.'}
        </p>}
        <div className="grid gap-2 pt-1">
          <p aria-live="polite" className="text-sm text-secondary">
            {changed.length ? `${changed.length} ${changed.length === 1 ? 'student' : 'students'} with changes` : 'No changes to submit'}
          </p>
          <Action type="submit" disabled={saving || !changed.length || containsBlank}>
            {saving ? 'Submitting…' : 'Submit feedback'}
          </Action>
        </div>
      </form> : <Panel><p className="text-sm text-secondary">No students are enrolled in this class.</p></Panel>}
    </Resource>
  </div>
}

export default function ClassFeedback({ path }) {
  const classes = useResource(`${path}/study-feedback/classes`, { revalidate: true })
  const [openedClass, setOpenedClass] = useState(null)

  function feedbackPath(className) {
    return `${path}/study-feedback?${new URLSearchParams({ className })}`
  }

  function preloadRoster(className) {
    request(feedbackPath(className)).catch(() => {})
  }

  if (openedClass) return <ClassFeedbackForm key={openedClass}
    path={feedbackPath(openedClass)} className={openedClass}
    onBack={() => setOpenedClass(null)} />

  return <Resource resource={classes}>
    <Panel className="space-y-2">
      <h2 className="text-base font-bold">Choose a class</h2>
      {classes.data?.length ? <ul className="divide-y divide-border">
        {classes.data.map((className) => <li key={className}>
          <button type="button" onClick={() => setOpenedClass(className)} onFocus={() => preloadRoster(className)}
            onPointerEnter={(event) => { if (event.pointerType === 'mouse') preloadRoster(className) }}
            className="flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-sm font-semibold hover:bg-primary-light focus-visible:outline-2 focus-visible:outline-primary">
            <span className="min-w-0 wrap-anywhere">{className}</span>
            <ChevronRight size={17} className="shrink-0 text-secondary" aria-hidden="true" />
          </button>
        </li>)}
      </ul> : <p className="text-sm text-secondary">No active classes are available.</p>}
    </Panel>
  </Resource>
}
