import { GraduationCap, UserMinus } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { Field } from '../../components/admin/fields.jsx'
import { Action, Panel, Resource } from '../../components/admin/ui.jsx'
import { profileInitials } from '../../components/common/profileInitials.js'
import { useCatalog, useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'

const actions = [
  { value: 'promote', label: 'Promote', Icon: GraduationCap },
  { value: 'left', label: 'Left Students', Icon: UserMinus },
]

function ClassPicker({ id, label, names, value, onChange }) {
  return <Field id={id} label={label} value={value} onChange={(event) => onChange(event.target.value)}
    options={[{ value: '', label: 'Select a class' }, ...names.map((name) => ({ value: name, label: name }))]} />
}

function ClassSetup({ name, onCreate }) {
  return <Panel className="space-y-3">
    <p className="text-sm wrap-anywhere">{name} is saved but has no active regular room. Create or activate one to manage enrollments.</p>
    <Action quiet onClick={onCreate}>Create room</Action>
  </Panel>
}

export default function PromoteStudents({ path, onCreate }) {
  const grades = useResource(path + '/grades', { revalidate: true })
  const classes = useCatalog(path + '/class-options?regularOnly=true', { revalidate: true })
  const [action, setAction] = useState('promote')
  const [source, setSource] = useState('')
  const [saving, setSaving] = useState(false)
  const batches = classes.data ?? []
  const activeNames = new Set(batches.map((batch) => batch.className).filter(Boolean))
  const names = [...new Set([...(grades.data ?? []), ...activeNames])]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))

  return <fieldset disabled={saving} className="min-w-0 space-y-4 pt-2">
    <legend className="sr-only">Manage class enrollment</legend>
    <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1">
      {actions.map(({ value, label, Icon }) => <button type="button" key={value} aria-pressed={action === value}
        onClick={() => setAction(value)}
        className="flex min-h-12 items-center justify-center gap-2 rounded-xl px-2 text-sm font-bold text-secondary aria-pressed:bg-white aria-pressed:text-primary-dark aria-pressed:shadow-sm">
        <Icon size={18} aria-hidden="true" />{label}
      </button>)}
    </div>
    <Resource resource={grades.loading || grades.error ? grades : classes}>
      {names.length ? <ClassPicker id="source-class" label="Current class" names={names} value={source} onChange={setSource} />
        : <Panel>No classes found.</Panel>}
      {source && !activeNames.has(source) && <ClassSetup name={source} onCreate={onCreate} />}
      {source && activeNames.has(source) && <PromotionRoster key={action + source} path={path} source={source} action={action}
        batches={batches} onCreate={onCreate} names={names.filter((name) => name !== source)} saving={saving} setSaving={setSaving} />}
    </Resource>
  </fieldset>
}

function PromotionRoster({ path, source, action, names, batches, onCreate, saving, setSaving }) {
  const roster = useResource(path + '/promotions?className=' + encodeURIComponent(source), { revalidate: true })
  const [destination, setDestination] = useState('')
  const [room, setRoom] = useState('')
  const [selected, setSelected] = useState(new Set())
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const promoting = action === 'promote'
  const rooms = batches.filter((batch) => batch.className === destination)
  const target = rooms.length === 1 ? rooms[0] : rooms.find((batch) => batch._id === room)
  const students = roster.data ?? []
  const visible = students.filter(({ name }) => name.toLowerCase().includes(search.trim().toLowerCase()))
  const all = visible.length > 0 && visible.every(({ _id }) => selected.has(_id))
  const chosen = students.filter(({ _id }) => selected.has(_id))

  function toggle(entries, checked) {
    const next = new Set(selected)
    for (const { _id } of entries) {
      if (checked) next.add(_id)
      else next.delete(_id)
    }
    setSelected(next)
  }

  async function save() {
    if (!chosen.length || saving || (promoting && !target)) return
    const count = chosen.length + (chosen.length === 1 ? ' student' : ' students')
    const to = destination + (rooms.length > 1 ? ' (' + target?.name + ')' : '')
    const question = promoting ? `Move ${count} from ${source} to ${to}?` : `Mark ${count} as having left ${source}?`
    const preview = chosen.slice(0, 6).map(({ name }) => name).join(', ') + (chosen.length > 6 ? ' and ' + (chosen.length - 6) + ' more' : '')
    if (!window.confirm(question + '\n\n' + preview + '\n\nAll enrollments in this class end immediately. Billing changes apply from this month. Other classes and past payments are kept.')) return
    setSaving(true)
    setError('')
    try {
      await request(path + '/promotions', {
        method: 'post', timeout: 90000,
        data: { action, className: source, studentIds: chosen.map(({ _id }) => _id),
          ...(promoting && { destinationClass: destination, destinationId: target._id }) },
      })
      toast.success(promoting ? `${count} moved to ${to}.` : `${count} marked as left.`)
      setSelected(new Set())
      setSearch('')
      roster.retry()
    } catch (failure) {
      setError(failure.message)
      if (failure.status === 409) roster.retry()
    } finally {
      setSaving(false)
    }
  }

  return <>
    {promoting ? <>
      {names.length ? <ClassPicker id="destination-class" label="Next class" names={names} value={destination}
        onChange={(value) => { setDestination(value); setRoom('') }} /> : <Panel>Create another regular class to promote students.</Panel>}
      {destination && !rooms.length && <ClassSetup name={destination} onCreate={onCreate} />}
      {rooms.length > 1 && <Field id="destination-room" label="Destination room" value={room}
        onChange={(event) => setRoom(event.target.value)}
        options={[{ value: '', label: 'Select a room' }, ...rooms.map(({ _id, name }) => ({ value: _id, label: name }))]} />}
    </> : <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Selected students will leave this class. Their accounts and payment history will stay available.</p>}
    <Resource resource={roster}>
      {!students.length ? <Panel>No students enrolled in this class.</Panel> : <>
        <Field id="promotion-search" type="search" label="Search students" value={search} onChange={(event) => setSearch(event.target.value)} />
        <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
          <label className="flex min-h-12 items-center gap-3 bg-indigo-50 px-3 text-sm font-bold text-indigo-900">
            <input type="checkbox" className="size-5 accent-indigo-700" checked={all} disabled={!visible.length}
              onChange={(event) => toggle(visible, event.target.checked)} />
            {search.trim() ? 'Select matches' : 'Select all'}
            <span className="ml-auto text-xs" aria-live="polite">{chosen.length} of {students.length} selected</span>
          </label>
          {!visible.length && <p className="p-4 text-sm text-secondary">No matching students.</p>}
          <ul className="divide-y divide-border">
            {visible.map((student) => <li key={student._id}>
              <label className="flex cursor-pointer items-center gap-3 p-3 hover:bg-indigo-50/50">
                <input type="checkbox" className="size-5 shrink-0 accent-indigo-700" checked={selected.has(student._id)}
                  onChange={(event) => toggle([student], event.target.checked)} />
                <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-800">{profileInitials(student.name)}</span>
                <span className="min-w-0 text-sm font-semibold wrap-anywhere">{student.name}</span>
                {student.status === 'BLOCKED' && <span className="ml-auto text-xs text-secondary">Blocked</span>}
              </label>
            </li>)}
          </ul>
        </div>
        <div className="sticky bottom-0 z-10 space-y-2 bg-white p-2 pb-[max(.75rem,env(safe-area-inset-bottom))]">
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <button type="button" disabled={!chosen.length || (promoting && !target) || saving} onClick={save}
            className={`min-h-12 w-full rounded-xl px-3 text-sm font-bold text-white disabled:opacity-50 ${promoting ? 'bg-indigo-700' : 'bg-rose-700'}`}>
            {saving ? 'Saving...' : promoting ? 'Promote' : 'Mark as left'} ({chosen.length})
          </button>
        </div>
      </>}
    </Resource>
  </>
}
