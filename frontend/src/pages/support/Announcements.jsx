import { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { Megaphone, Trash2 } from 'lucide-react'
import toast from 'react-hot-toast'
import { Field } from '../../components/admin/fields.jsx'
import { Action, Pagination, Panel, Resource } from '../../components/admin/ui.jsx'
import { useNotificationUpdates } from '../../hooks/useNotificationUpdates.js'
import { useList } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

function ComposeDialog({ admin, onClose, onPosted }) {
  const dialog = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { dialog.current?.showModal() }, [])

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      await request('/announcements', { method: 'post', data: { title: fields.get('title'), message: fields.get('message') } })
      toast.success('Announcement posted.')
      dialog.current?.close()
      onPosted()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <dialog ref={dialog} onClose={onClose} onCancel={(event) => { if (busy) event.preventDefault() }}
    aria-labelledby="announcement-form-title"
    className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-border bg-surface p-4 text-heading shadow-xl backdrop:bg-black/50 sm:p-5">
    <form className="space-y-3" onSubmit={submit}>
      <h2 id="announcement-form-title" className="text-lg font-bold">New announcement</h2>
      <p className="rounded-xl bg-primary-light px-3 py-2 text-xs font-semibold text-primary-dark">
        {admin ? 'Sent to every teacher and student in all organizations.' : 'Sent to all students in your organization.'}
      </p>
      <Field label="Title" name="title" maxLength={120} required disabled={busy} />
      <Field label="Message" name="message" multiline rows={5} maxLength={3000} required disabled={busy} />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Action quiet disabled={busy} onClick={() => dialog.current?.close()}>Cancel</Action>
        <Action type="submit" disabled={busy}>{busy ? 'Posting…' : 'Post announcement'}</Action>
      </div>
    </form>
  </dialog>
}

const authorLabel = { SUPER_ADMIN: 'Admin', TEACHER: 'Teacher' }

export default function Announcements() {
  const { user, csrfToken } = useSelector((state) => state.auth)
  const admin = user.role === 'SUPER_ADMIN'
  const canPost = admin || user.role === 'TEACHER'
  const list = useList('/announcements')
  const [composing, setComposing] = useState(false)
  const [busy, setBusy] = useState(null)
  // New announcements arrive over the live connection and refresh this list straight away.
  useNotificationUpdates(csrfToken, list.retry, 'announcements')

  async function remove(id) {
    if (!window.confirm('Delete this announcement for everyone?')) return
    setBusy(id)
    try {
      await request(`/announcements/${id}`, { method: 'delete' })
      toast.success('Announcement deleted.')
      list.retry()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setBusy(null)
    }
  }

  return <section className="space-y-3" aria-label="Announcements">
    {canPost && <button type="button" aria-haspopup="dialog" onClick={() => setComposing(true)}
      className="flex w-full items-center gap-3 rounded-2xl border border-dashed border-primary bg-primary-light/50 p-3 text-left hover:bg-primary-light">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-dark text-white"><Megaphone size={18} aria-hidden="true" /></span>
      <span className="min-w-0">
        <strong className="block text-sm text-primary-dark">Post an announcement</strong>
        <span className="text-xs text-secondary">{admin ? 'Every teacher and student will see it instantly.' : 'All your students will see it instantly.'}</span>
      </span>
    </button>}
    {composing && <ComposeDialog admin={admin} onClose={() => setComposing(false)} onPosted={list.retry} />}
    <Resource resource={list}>
      {list.data?.items.length ? <ul className="space-y-2">
        {list.data.items.map((item) => <li key={item._id} className="rounded-2xl border border-border bg-surface p-3 shadow-sm sm:p-4">
          <div className="flex items-start gap-3">
            <span className={`grid size-9 shrink-0 place-items-center rounded-full ${item.authorRole === 'SUPER_ADMIN' ? 'bg-violet-100 text-violet-800' : 'bg-blue-100 text-blue-800'}`}>
              <Megaphone size={16} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="font-bold wrap-anywhere">{item.title}</h3>
              <p className="text-xs text-secondary wrap-anywhere">
                {item.authorName} · {authorLabel[item.authorRole]}
                {admin && ` · ${item.organizationId?.name ?? 'All organizations'}`} · {date.format(new Date(item.createdAt))}
              </p>
            </div>
            {(admin || item.mine) && <button type="button" aria-label={`Delete ${item.title}`} disabled={busy !== null}
              onClick={() => remove(item._id)} className="grid size-9 shrink-0 place-items-center rounded-lg text-red-700 hover:bg-red-50 disabled:opacity-50">
              <Trash2 size={16} aria-hidden="true" />
            </button>}
          </div>
          <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">{item.message}</p>
        </li>)}
      </ul> : <Panel><p className="text-sm text-secondary">No announcements yet.</p></Panel>}
      <Pagination list={list} />
    </Resource>
  </section>
}
