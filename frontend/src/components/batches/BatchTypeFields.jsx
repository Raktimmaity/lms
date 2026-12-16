import { GraduationCap, LockKeyhole, Sparkles } from 'lucide-react'
import { Field } from '../admin/fields.jsx'
import { Resource } from '../admin/ui.jsx'
import { accessLabels } from './batchPolicy.js'

const choices = [
  { value: 'regular', label: 'Regular Batch', description: 'Tuition classes for enrolled students.', Icon: GraduationCap, tone: 'text-blue-700' },
  { value: 'special', label: 'Special Batch', description: 'Programs for eligible students across classes.', Icon: Sparkles, tone: 'text-violet-700' },
  { value: 'private', label: 'Private Room', description: 'Invite a school group to an isolated room.', Icon: LockKeyhole, tone: 'text-amber-700' },
]
const specialModes = ['all_registered', 'selected_classes', 'selected_batches', 'selected_students']
const selectionFields = { selected_classes: 'classes', selected_batches: 'batches', selected_students: 'students' }

export function BatchTypeCards({ value, onChange, locked }) {
  return <fieldset className="space-y-2" disabled={locked}>
    <legend className="font-bold">Batch type</legend>
    <div className="grid gap-2 sm:grid-cols-3">
      {choices.map(({ value: key, label, description, Icon, tone }) => (
        <label key={key} className="flex min-w-0 gap-2 rounded-xl border border-border p-3 has-checked:border-primary has-checked:bg-primary-light has-focus-visible:outline-2 has-focus-visible:outline-primary">
          <input type="radio" name="batch-category" checked={value === key} onChange={() => onChange(key)}
            className="mt-1 size-4 shrink-0 accent-primary" />
          <span className="min-w-0">
            <Icon size={20} className={tone} aria-hidden="true" />
            <strong className="mt-1 block text-sm">{label}</strong>
            <span className="block text-xs text-secondary">{description}</span>
          </span>
        </label>
      ))}
    </div>
    {locked && <p className="text-xs text-secondary">The batch type is fixed after creation to protect its existing content.</p>}
  </fieldset>
}

export function SpecialAccessFields({ register, mode, selection, onSelect, options, legacy, errors }) {
  const field = selectionFields[mode]
  const rows = options.data?.[field] ?? []
  return <fieldset className="space-y-3 rounded-xl border border-border p-3">
    <legend className="px-1 font-bold">Access Management</legend>
    <Field label="Student access" {...register('accessMode')} options={[
      ...(legacy ? [{ value: 'legacy', label: 'Keep existing eligibility rules' }] : []),
      ...specialModes.map((value) => ({ value, label: accessLabels[value] })),
    ]} />
    {legacy && mode === 'legacy' && <p className="text-sm text-secondary">{legacy}</p>}
    {field && <Resource resource={options}>
      <details className="rounded-xl border border-border p-2">
        <summary className="cursor-pointer p-1 text-sm font-semibold">Choose {field} ({selection.length} selected)</summary>
        <div className="mt-2 grid max-h-56 gap-1 overflow-y-auto p-1">
          {rows.map(({ _id, name }) => {
            const key = field === 'classes' ? _id.toLowerCase() : _id
            return <label key={_id} className="flex min-h-9 items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={selection.includes(key)}
                onChange={(event) => onSelect(event.target.checked ? [...selection, key] : selection.filter((id) => id !== key))} />
              <span className="wrap-anywhere">{name}</span>
            </label>
          })}
          {rows.length === 0 && <p className="text-sm text-secondary">No eligible {field} are available.</p>}
        </div>
      </details>
    </Resource>}
    {errors?.message && <p role="alert" className="text-sm text-red-700">{errors.message}</p>}
  </fieldset>
}
