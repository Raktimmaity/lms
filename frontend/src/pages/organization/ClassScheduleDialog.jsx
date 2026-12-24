import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Field } from '../../components/admin/fields.jsx'
import { Action } from '../../components/admin/ui.jsx'
import { formatTime } from '../../components/common/formatTime.js'
import { request } from '../../services/api.js'

const dateLabel = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })

export default function ClassScheduleDialog({ slot, today, path, onClose, onChanged }) {
  const dialog = useRef(null)
  const [action, setAction] = useState('reschedule')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { dialog.current?.showModal() }, [])

  async function save(event) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    const fields = new FormData(event.currentTarget)
    try {
      await request(`${path}/batches/${slot.batchId}/class-schedule`, {
        method: 'post',
        data: {
          action, date: slot.date, startTime: slot.startTime,
          ...(action === 'reschedule'
            ? { newDate: fields.get('newDate'), newStartTime: fields.get('newStartTime') }
            : { reason: fields.get('reason') }),
        },
      })
      toast.success(action === 'reschedule' ? 'Class rescheduled. Students notified.' : 'Class cancelled. Students notified.')
      dialog.current?.close()
      onChanged()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <dialog ref={dialog} onClose={onClose} onCancel={(event) => { if (busy) event.preventDefault() }}
    aria-labelledby="class-schedule-dialog-title"
    className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-2xl border border-border bg-surface p-4 text-heading shadow-xl backdrop:bg-black/50">
    <form onSubmit={save} className="space-y-3">
      <div>
        <h2 id="class-schedule-dialog-title" className="text-lg font-bold">Change class schedule</h2>
        <p className="text-sm font-semibold wrap-anywhere">{slot.name}</p>
        <p className="text-xs text-secondary">{dateLabel.format(new Date(slot.date))} · {formatTime(slot.startTime)} IST</p>
      </div>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Schedule change">
        {['reschedule', 'cancel'].map((option) => <Action key={option} quiet aria-pressed={action === option}
          className={`min-h-11 rounded-xl border border-border px-2 text-sm font-semibold ${action === option ? 'bg-primary-light text-primary-dark' : 'bg-surface'}`}
          disabled={busy} onClick={() => { setAction(option); setError('') }}>
          {option === 'reschedule' ? 'Reschedule' : 'Cancel class'}
        </Action>)}
      </div>
      {action === 'reschedule' ? <div className="grid grid-cols-2 gap-2">
        <Field label="New date" name="newDate" type="date" min={today} defaultValue={slot.date} required disabled={busy} />
        <Field label="New start time (IST)" name="newStartTime" type="time" defaultValue={slot.startTime} required disabled={busy} />
      </div> : <Field label="Reason (optional)" name="reason" multiline rows={2} maxLength={120} disabled={busy} />}
      <p className="text-xs text-secondary">This applies to this session only. Students will receive a notification.</p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Action quiet disabled={busy} onClick={() => dialog.current?.close()}>Back</Action>
        <Action type="submit" disabled={busy}>{busy ? 'Saving…' : action === 'reschedule' ? 'Save new time' : 'Confirm cancellation'}</Action>
      </div>
    </form>
  </dialog>
}
