import { TriangleAlert } from 'lucide-react'
import { useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Field } from '../../components/admin/fields.jsx'
import { Action, Panel, Resource } from '../../components/admin/ui.jsx'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { useCatalog, useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'

const grades = Array.from({ length: 12 }, (_, index) => `Class ${index + 1}`)
const keyFor = (name) => name.normalize('NFKC').toLowerCase()

function GradeSelection({ workspacePath, initial, onSaved }) {
  const dialog = useRef(null)
  const classes = useCatalog(workspacePath + '/class-options?regularOnly=true', { revalidate: true })
  const [selected, setSelected] = useState(initial)
  const [custom, setCustom] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const choices = [...new Set([...grades, ...initial, ...selected])]
  const name = custom.trim().replace(/\s+/gu, ' ')
  const match = choices.find((choice) => keyFor(choice) === keyFor(name))

  const values = choices.filter((grade) => selected.includes(grade))
  if (name && !values.includes(match)) values.push(match ?? name)
  const removed = initial.filter((grade) => !values.includes(grade))
  const active = new Set(classes.data?.map((batch) => batch.className))

  function toggle(grade) {
    setSelected((current) => current.includes(grade)
      ? current.filter((value) => value !== grade) : [...current, grade])
  }

  function addCustom() {
    if (!name) return
    setSelected([...new Set([...selected, match ?? name])])
    setCustom('')
  }

  function review(event) {
    event.preventDefault()
    if (saving) return
    if (removed.length) dialog.current.showModal()
    else void save()
  }

  async function save() {
    if (saving) return
    dialog.current.close()
    setSaving(true)
    setError('')
    try {
      await request(workspacePath + '/grades', { method: 'put', data: { grades: values } })
      toast.success('Classes saved.')
      onSaved(values)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return <Panel>
    <form onSubmit={review} className="space-y-5">
      <fieldset disabled={saving} className="space-y-3">
        <legend className="font-bold">Which classes do you teach?</legend>
        <p className="text-sm text-secondary">Select all that apply. Only saved classes appear when you create a room.</p>
        <div className="grid grid-cols-2 min-[400px]:grid-cols-3 gap-2">
          {choices.map((grade) => <label key={grade} className="flex min-h-12 items-center gap-2 rounded-xl border border-border px-2 py-1 text-sm font-semibold has-checked:border-primary has-checked:bg-primary-light">
            <input type="checkbox" checked={selected.includes(grade)} onChange={() => toggle(grade)}
              className="size-4 shrink-0 accent-primary" />
            <span className="wrap-anywhere">{grade}</span>
          </label>)}
        </div>
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Field label="Custom class" name="customClass" placeholder="e.g. Kindergarten" maxLength={80}
              value={custom} onChange={(event) => setCustom(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  addCustom()
                }
              }} />
          </div>
          <Action quiet disabled={!name} onClick={addCustom}>Add</Action>
        </div>
        {removed.length > 0 && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 wrap-anywhere">
          Saving will remove {removed.join(', ')} from your saved classes. You can review this change before saving.
        </p>}
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <PrimaryButton type="submit" loading={saving} loadingLabel="Saving…">Save classes</PrimaryButton>
    </form>
    <dialog ref={dialog} aria-labelledby="remove-classes-title" aria-describedby="remove-classes-description"
      className="org-delete-dialog fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl bg-white p-5 text-heading shadow-xl">
      <span className="mb-3 grid size-11 place-items-center rounded-full bg-amber-100 text-amber-800">
        <TriangleAlert size={23} aria-hidden="true" />
      </span>
      <h2 id="remove-classes-title" className="text-lg font-bold">Remove {removed.length === 1 ? 'this class' : 'these classes'} from your list?</h2>
      <ul className="my-3 max-h-[30dvh] divide-y divide-amber-200 overflow-y-auto rounded-xl bg-amber-50 px-3 text-sm text-amber-950">
        {removed.map((grade) => <li key={grade} className="flex flex-wrap items-center justify-between gap-2 py-2">
          <strong className="min-w-0 wrap-anywhere">{grade}</strong>
          {active.has(grade) && <span className="rounded-full bg-amber-200 px-2 py-1 text-xs font-semibold">Active</span>}
        </li>)}
      </ul>
      <p id="remove-classes-description" className="text-sm text-secondary">
        To use {removed.length === 1 ? 'this class' : 'these classes'} in Add Student or Create Room again, reselect and save.
        Existing rooms, students, lessons and fee records will stay intact.
      </p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button type="button" onClick={() => dialog.current.close()}
          className="min-h-11 rounded-xl border border-border text-sm font-semibold">Cancel</button>
        <button type="button" disabled={saving} onClick={save}
          className="min-h-11 rounded-xl bg-red-600 px-2 text-sm font-semibold text-white">Remove and save</button>
      </div>
    </dialog>
  </Panel>
}

export default function Classes({ workspacePath, onSaved }) {
  const path = `${workspacePath}/grades`
  const resource = useResource(path)
  return <Resource resource={resource}>
    {resource.data && <GradeSelection workspacePath={workspacePath} initial={resource.data} onSaved={onSaved} />}
  </Resource>
}
