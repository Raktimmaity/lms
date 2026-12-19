import { Ban, Trash2, UserRoundCheck } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

const actions = {
  block: { label: 'Block student', progress: 'Blocking…', Icon: Ban },
  unblock: { label: 'Unblock student', progress: 'Unblocking…', Icon: UserRoundCheck },
  delete: { label: 'Delete permanently', progress: 'Deleting…', Icon: Trash2 },
}
const exitDuration = 170

export default function StudentActionDialog({ action, student, onConfirm, onClose }) {
  const dialog = useRef(null)
  const cancel = useRef(null)
  const id = useId()
  const [busy, setBusy] = useState(false)
  const [closing, setClosing] = useState(null)
  const [error, setError] = useState('')
  const { label, progress, Icon } = actions[action]

  useEffect(() => {
    if (!dialog.current.open) {
      dialog.current.showModal()
      cancel.current.focus()
    }
  }, [])

  useEffect(() => {
    if (!closing) return
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : exitDuration
    const timer = window.setTimeout(() => dialog.current?.close(), duration)
    return () => window.clearTimeout(timer)
  }, [closing])

  function dismiss() {
    if (!busy && !closing) setClosing({ confirmed: false })
  }

  async function confirm(event) {
    event.preventDefault()
    if (busy || closing) return
    setError('')
    setBusy(true)
    try {
      await onConfirm(student, action)
      setClosing({ confirmed: true })
    } catch (failure) {
      setError(failure.message)
      setBusy(false)
    }
  }

  const disabled = busy || Boolean(closing)
  return <dialog ref={dialog} data-closing={Boolean(closing)} style={{ '--org-student-dialog-exit': `${exitDuration}ms` }}
    onClose={() => onClose(Boolean(closing?.confirmed))}
    onCancel={(event) => { event.preventDefault(); dismiss() }}
    aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}
    className="org-delete-dialog org-student-action-dialog m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-border bg-surface p-5 text-heading shadow-xl">
    <span className={`mb-3 grid size-11 place-items-center rounded-xl ${action === 'unblock' ? 'bg-primary-light text-primary-dark' : 'bg-red-50 text-red-700'}`}>
      <Icon size={21} aria-hidden="true" />
    </span>
    <h2 id={`${id}-title`} className="text-lg font-bold">{label}?</h2>
    <p id={`${id}-description`} className="mt-2 text-sm text-secondary wrap-anywhere">
      {action === 'delete' ? <>This permanently deletes <strong>{student.name}</strong>, their login, enrollments, fee records, submissions, and doubts.</>
        : action === 'block' ? <><strong>{student.name}</strong> will lose access to the student portal until unblocked.</>
        : <><strong>{student.name}</strong> will be able to sign in again if their student login has been enabled.</>}
    </p>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    <form onSubmit={confirm} aria-busy={busy} className="mt-5 grid grid-cols-2 gap-2">
      <button ref={cancel} type="button" disabled={disabled} onClick={dismiss}
        className="min-h-11 rounded-xl border border-border px-2 text-sm font-semibold hover:bg-background disabled:opacity-60">Cancel</button>
      <button type="submit" disabled={disabled}
        className={`min-h-11 rounded-xl px-2 text-sm font-semibold text-white disabled:opacity-60
          ${action === 'unblock' ? 'bg-primary-dark hover:bg-primary' : 'bg-red-700 hover:bg-red-800'}`}>
        {busy ? progress : label}
      </button>
    </form>
  </dialog>
}
