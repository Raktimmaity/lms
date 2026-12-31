import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSelector } from 'react-redux'
import { Star } from 'lucide-react'
import toast from 'react-hot-toast'
import { Field } from '../../components/admin/fields.jsx'
import { Action, Pagination, Panel, Resource } from '../../components/admin/ui.jsx'
import { useSupport } from '../../hooks/SupportContext.js'
import { useList } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'
import Announcements from './Announcements.jsx'

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
const categories = [
  { value: 'feedback', label: 'App feedback' },
  { value: 'bug', label: 'Bug report' },
  { value: 'suggestion', label: 'Suggested feature' },
]
const categoryLabels = Object.fromEntries(categories.map(({ value, label }) => [value, label]))
const stars = [1, 2, 3, 4, 5]
const statuses = {
  new: ['New', 'bg-amber-100 text-amber-900'],
  read: ['Read', 'bg-blue-100 text-blue-900'],
  solved: ['Solved', 'bg-emerald-100 text-emerald-900'],
}

function SupportForm({ onClose, onSent }) {
  const dialog = useRef(null)
  const [kind, setKind] = useState('feedback')
  const [rating, setRating] = useState(0)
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
      await request('/support', {
        method: 'post',
        data: { kind, message: fields.get('message'), ...(kind === 'feedback' && { rating }) },
      })
      toast.success(`${categoryLabels[kind]} sent.`)
      dialog.current?.close()
      onSent()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <dialog ref={dialog} onClose={onClose} onCancel={(event) => { if (busy) event.preventDefault() }}
    aria-labelledby="support-form-title"
    className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-border bg-surface p-4 text-heading shadow-xl backdrop:bg-black/50 sm:p-5">
    <form className="space-y-3" onSubmit={submit}>
      <h2 id="support-form-title" className="text-lg font-bold">Add feedback</h2>
      <Field label="Category" name="kind" options={categories} value={kind}
        onChange={(event) => setKind(event.target.value)} disabled={busy} />
      {kind === 'feedback' && <fieldset disabled={busy}>
        <legend className="text-sm font-semibold">App rating</legend>
        <div className="flex gap-1">
          {stars.map((value) => <label key={value} className="cursor-pointer">
            <input type="radio" name="rating" className="peer sr-only" value={value} required
              checked={rating === value} onChange={() => setRating(value)} aria-label={`${value} ${value === 1 ? 'star' : 'stars'}`} />
            <span className={`grid size-10 place-items-center rounded-lg peer-focus-visible:ring-2 peer-focus-visible:ring-primary ${value <= rating ? 'text-amber-600' : 'text-secondary'}`}>
              <Star size={23} fill={value <= rating ? 'currentColor' : 'none'} aria-hidden="true" />
            </span>
          </label>)}
        </div>
      </fieldset>}
      <Field label={kind === 'bug' ? 'What happened?' : kind === 'suggestion' ? 'What feature would you like?' : 'Tell us about your experience'}
        name="message" multiline rows={3} maxLength={3000} required disabled={busy} />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Action quiet disabled={busy} onClick={() => dialog.current?.close()}>Cancel</Action>
        <Action type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send submission'}</Action>
      </div>
    </form>
  </dialog>
}

function SupportList({ tab, kind, admin }) {
  const { revision, refresh } = useSupport()
  const list = useList('/support', { tab, kind })
  const [busy, setBusy] = useState(null)
  const retry = useEffectEvent(list.retry)
  useEffect(() => {
    if (revision) retry()
  }, [revision])

  async function setStatus(id, status) {
    setBusy(id)
    try {
      const result = await request(`/support/${id}/status`, { method: 'patch', data: { status } })
      if (!list.filters.status) {
        list.updateData((data) => ({ ...data, items: data.items.map((item) => item._id === id ? { ...item, status: result.status } : item) }))
      }
      refresh()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setBusy(null)
    }
  }

  return <section className="space-y-2" aria-label={tab === 'mine' ? 'My submissions' : 'Support inbox'}>
    {tab === 'incoming' && <label className="flex flex-wrap items-center gap-2 text-xs font-semibold">
      Status
      <select value={list.filters.status ?? ''} onChange={(event) => list.setFilter('status', event.target.value)}
        className="min-h-10 rounded-xl border border-border bg-surface px-3 text-sm">
        <option value="">All statuses</option>
        {Object.entries(statuses).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>}
    <Resource resource={list}>
      {list.data?.items.length ? <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
        {list.data.items.map((item) => {
          const [status, color] = statuses[item.status]
          return <li key={item._id} className="space-y-2 px-3 py-3 sm:px-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-secondary">{categoryLabels[item.kind]} · {date.format(new Date(item.createdAt))}</p>
                {item.subject && <h3 className="text-sm font-bold wrap-anywhere">{item.subject}</h3>}
                {item.rating > 0 && <span className="mt-0.5 inline-flex gap-0.5 text-amber-600" role="img" aria-label={`${item.rating} out of 5 stars`}>
                  {stars.map((value) => <Star key={value} size={14} fill={value <= item.rating ? 'currentColor' : 'none'} aria-hidden="true" />)}
                </span>}
                {tab === 'incoming' && <p className="text-xs text-secondary wrap-anywhere">
                  {item.reporterName} · {item.reporterRole === 'TEACHER' ? 'Teacher' : 'Student'}
                  {admin && item.organizationId?.name && ` · ${item.organizationId.name}`}
                </p>}
              </div>
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${color}`}>{status}</span>
            </div>
            <p className="text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">{item.message}</p>
            {tab === 'incoming' && item.status !== 'solved' && <div className="flex flex-wrap gap-2">
              {item.status === 'new' && <Action quiet disabled={busy !== null} onClick={() => setStatus(item._id, 'read')}>Mark read</Action>}
              <Action quiet disabled={busy !== null} onClick={() => setStatus(item._id, 'solved')}>Mark solved</Action>
            </div>}
          </li>
        })}
      </ul> : <Panel><p className="text-sm text-secondary">{tab === 'mine' ? 'You have no support submissions yet.' : 'No submissions match this view.'}</p></Panel>}
      <Pagination list={list} />
    </Resource>
  </section>
}

export default function SupportPage({ actionSlot }) {
  const role = useSelector((state) => state.auth.user.role)
  const admin = role === 'SUPER_ADMIN'
  const teacher = role === 'TEACHER'
  const { unread, refresh } = useSupport()
  const [view, setView] = useState('announcements')
  const [composing, setComposing] = useState(false)
  const announcements = { value: 'announcements', label: 'Announcements' }
  const tabs = admin ? [announcements, { value: 'bug', label: 'Bug reports' }, { value: 'feedback', label: 'App feedback' }, { value: 'suggestion', label: 'Suggested features' }]
    : teacher ? [announcements, { value: 'mine', label: 'My submissions' }, { value: 'feedback', label: 'Feedback inbox' }]
      : [announcements, { value: 'mine', label: 'My submissions' }]
  return <div className="mx-auto w-full max-w-3xl space-y-3">
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Support views">
      {tabs.map(({ value, label }) => <Action key={value} quiet aria-pressed={view === value} onClick={() => setView(value)}
        className={`min-h-11 rounded-xl border border-border px-3 text-sm font-semibold ${view === value ? 'bg-primary-light text-primary-dark' : 'bg-surface'}`}>
        {label}{teacher && value === 'feedback' && unread > 0 && ` (${unread})`}
      </Action>)}
    </div>
    {!admin && actionSlot && createPortal(
      <Action aria-haspopup="dialog" className="grid min-h-11 w-full place-items-center rounded-xl text-sm font-semibold text-primary-dark hover:bg-primary-light"
        onClick={() => setComposing(true)}>Add</Action>,
      actionSlot,
    )}
    {composing && <SupportForm onClose={() => setComposing(false)} onSent={() => {
      setView('mine')
      refresh()
    }} />}
    {view === 'announcements' ? <Announcements />
      : <SupportList key={view} tab={view === 'mine' ? 'mine' : 'incoming'} kind={view === 'mine' ? undefined : view} admin={admin} />}
  </div>
}
