import { Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

export default function DeleteDialog({ label, children, onConfirm, onClose }) {
  const dialog = useRef(null)
  const cancel = useRef(null)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!dialog.current.open) {
      dialog.current.showModal()
      cancel.current.focus()
    }
  }, [])

  async function confirm(event) {
    event.preventDefault()
    if (deleting) return
    setDeleting(true)
    setError('')
    try {
      await onConfirm()
      dialog.current?.close()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setDeleting(false)
    }
  }

  return <dialog ref={dialog} onClose={onClose} onCancel={(event) => { if (deleting) event.preventDefault() }}
    aria-labelledby="delete-dialog-title" aria-describedby="delete-dialog-description"
    className="org-delete-dialog m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-red-100 bg-white p-5 text-heading shadow-xl">
    <span className="mb-3 grid size-11 place-items-center rounded-xl bg-red-50 text-red-700">
      <Trash2 size={21} aria-hidden="true" />
    </span>
    <h2 id="delete-dialog-title" className="text-lg font-bold">{label}?</h2>
    <p id="delete-dialog-description" className="mt-2 text-sm text-secondary wrap-anywhere">
      {children}
    </p>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    <form onSubmit={confirm} className="mt-5 flex flex-wrap justify-end gap-2" aria-busy={deleting}>
      <button ref={cancel} type="button" disabled={deleting} onClick={() => dialog.current.close()}
        className="min-h-11 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-background disabled:opacity-60">Cancel</button>
      <button type="submit" disabled={deleting}
        className="min-h-11 rounded-xl bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60">
        {deleting ? 'Deleting…' : label}
      </button>
    </form>
  </dialog>
}
