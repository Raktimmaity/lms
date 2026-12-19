import { Clock3, Plus, Trash2 } from 'lucide-react'
import { useController, useWatch } from 'react-hook-form'
import { Field } from '../admin/fields.jsx'
import { weekdays } from '../admin/forms.js'
import { pretty } from '../admin/options.js'

function DayPicker({ control, index }) {
  const { field, fieldState } = useController({ control, name: `schedule.${index}.days` })
  const days = field.value ?? []
  return <fieldset>
    <legend className="sr-only">Days for time slot {index + 1}</legend>
    <div className="grid grid-cols-7 gap-1">
      {weekdays.map((day, i) => {
        const active = days.includes(day)
        return <button key={day} ref={i === 0 ? field.ref : undefined} type="button"
          aria-label={pretty(day)} aria-pressed={active} onBlur={field.onBlur}
          onClick={() => field.onChange(weekdays.filter((value) => value === day ? !active : days.includes(value)))}
          className={`min-h-11 rounded-lg border text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-primary ${active
            ? 'border-primary bg-primary text-white' : 'border-border bg-surface text-secondary hover:border-primary'}`}>
          {pretty(day).slice(0, 2)}
        </button>
      })}
    </div>
    {fieldState.error && <p role="alert" className="mt-1 text-sm text-red-700">{fieldState.error.message}</p>}
  </fieldset>
}

function minutes(time) {
  const [hours, mins] = time.split(':').map(Number)
  return hours * 60 + mins
}

function durationLabel(minutes) {
  return [Math.floor(minutes / 60) && `${Math.floor(minutes / 60)} hr`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ')
}

export default function WeeklySchedule({ control, register, schedule, errors }) {
  const groups = useWatch({ control, name: 'schedule' }) ?? []
  const count = groups.reduce((sum, group) => sum + group.days.length, 0)
  const durations = groups.map(({ startTime, endTime }) => startTime && endTime ? minutes(endTime) - minutes(startTime) : 0)
  const total = groups.reduce((sum, group, index) => sum + group.days.length * durations[index], 0)
  const complete = groups.every((group, index) => group.days.length && durations[index] > 0)

  return <section aria-labelledby="weekly-title" className="space-y-3">
    <div>
      <div className="flex items-center justify-between gap-2">
        <h2 id="weekly-title" className="font-bold">Weekly schedule</h2>
        <span className="text-xs text-secondary">India time (IST)</span>
      </div>
      <p className="mt-1 text-sm text-secondary">Select all days that share the same start and end time.</p>
    </div>
    {schedule.fields.map((entry, index) => <fieldset key={entry.id} className="min-w-0 space-y-3 rounded-2xl border border-border bg-background p-3">
      <legend className="sr-only">Time slot {index + 1}</legend>
      <div className="flex min-h-8 items-center gap-2">
        <Clock3 size={17} className="text-primary-dark" aria-hidden="true" />
        <span className="text-sm font-bold">Time slot {index + 1}</span>
        {durations[index] > 0 && <span className="rounded-full bg-primary-light px-2 py-1 text-xs font-semibold text-primary-dark">{durationLabel(durations[index])}</span>}
        {schedule.fields.length > 1 && <button type="button" onClick={() => schedule.remove(index)}
          aria-label={`Remove time slot ${index + 1}`} className="ml-auto grid size-11 place-items-center rounded-xl text-red-700 hover:bg-red-50">
          <Trash2 size={18} aria-hidden="true" />
        </button>}
      </div>
      <DayPicker control={control} index={index} />
      <div className="grid grid-cols-2 gap-2 [&_input]:bg-surface">
        {['startTime', 'endTime'].map((key) => <Field key={key} label={key === 'startTime' ? 'Start time' : 'End time'}
          type="time" {...register(`schedule.${index}.${key}`)} error={errors?.[index]?.[key]?.message} />)}
      </div>
    </fieldset>)}
    <button type="button" disabled={schedule.fields.length >= 21 || count >= 21}
      onClick={() => schedule.append({ days: [], startTime: '', endTime: '' }, { shouldFocus: false })}
      className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-primary bg-primary-light text-sm font-semibold text-primary-dark disabled:opacity-50">
      <Plus size={17} aria-hidden="true" /> Add another time slot
    </button>
    {complete && !errors && <p role="status" className="text-center text-sm font-semibold text-secondary">
      {count} {count === 1 ? 'session' : 'sessions'} per week · {durationLabel(total)} total
    </p>}
  </section>
}
