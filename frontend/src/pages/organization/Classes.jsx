import { useState } from 'react'
import toast from 'react-hot-toast'
import { Field } from '../../components/admin/fields.jsx'
import { Action, Panel, Resource } from '../../components/admin/ui.jsx'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'

const grades = Array.from({ length: 12 }, (_, index) => `Class ${index + 1}`)
const keyFor = (name) => name.normalize('NFKC').toLowerCase()

function GradeSelection({ path, initial, onSaved }) {
  const [selected, setSelected] = useState(initial)
  const [custom, setCustom] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const choices = [...new Set([...grades, ...initial, ...selected])]
  const name = custom.trim().replace(/\s+/gu, ' ')
  const match = choices.find((choice) => keyFor(choice) === keyFor(name))

  function toggle(grade) {
    setSelected((current) => current.includes(grade)
      ? current.filter((value) => value !== grade) : [...current, grade])
  }

  function addCustom() {
    if (!name) return
    setSelected([...new Set([...selected, match ?? name])])
    setCustom('')
  }

  async function save(event) {
    event.preventDefault()
    if (saving) return
    const values = choices.filter((grade) => selected.includes(grade))
    if (name && !values.includes(match)) values.push(match ?? name)
    setSaving(true)
    setError('')
    try {
      await request(path, { method: 'put', data: { grades: values } })
      toast.success('Classes saved.')
      onSaved(values)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return <Panel>
    <form onSubmit={save} className="space-y-5">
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
        <p className="text-xs text-secondary">Unchecking a class keeps its existing rooms.</p>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <PrimaryButton type="submit" loading={saving} loadingLabel="Saving…">Save classes</PrimaryButton>
    </form>
  </Panel>
}

export default function Classes({ workspacePath, onSaved }) {
  const path = `${workspacePath}/grades`
  const resource = useResource(path)
  return <Resource resource={resource}>
    {resource.data && <GradeSelection path={path} initial={resource.data} onSaved={onSaved} />}
  </Resource>
}
