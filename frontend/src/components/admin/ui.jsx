import { pretty } from './options.js'
import { AlertCircle, Inbox, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'

const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary-dark px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary'
const secondary = 'inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-white px-4 py-2 text-sm font-semibold hover:bg-primary-light'

export function Action({ to, children, quiet = false, ...props }) {
  const className = quiet ? secondary : primary
  return to
    ? <Link to={to} className={className} {...props}>{children}</Link>
    : <button type="button" className={`${className} disabled:opacity-50`} {...props}>{children}</button>
}

export function PageHeader({ title, description, create, action }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-secondary">{description}</p>}
      </div>
      {create && <Action to={create}><Plus size={18} aria-hidden="true" />{action}</Action>}
    </header>
  )
}

export function Panel({ children, className = '' }) {
  return <section className={`min-w-0 rounded-2xl border border-border bg-white p-4 shadow-sm sm:p-6 ${className}`}>{children}</section>
}

export function Status({ value }) {
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${value === 'ACTIVE' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>{pretty(value)}</span>
}

export function Resource({ resource, children, empty = false }) {
  if (resource.error) return (
    <Panel>
      <p role="alert" className="mb-3 flex items-center gap-2 text-sm text-red-700"><AlertCircle size={18} aria-hidden="true" />{resource.error.message}</p>
      <Action quiet onClick={resource.retry}>Retry</Action>
    </Panel>
  )
  if (resource.loading) return (
    <div aria-busy="true" aria-label="Loading" className="grid gap-3 sm:grid-cols-2">
      {[1, 2, 3, 4].map((item) => <div key={item} className="h-24 rounded-2xl bg-slate-200 motion-safe:animate-pulse" />)}
    </div>
  )
  if (empty) return (
    <Panel className="text-center text-secondary"><Inbox className="mx-auto mb-2" aria-hidden="true" />No records found.</Panel>
  )
  return children
}

export function Pagination({ list }) {
  if (!list.data || list.data.total <= list.data.limit && list.page === 1) return null
  const pages = Math.max(1, Math.ceil(list.data.total / list.data.limit))
  return (
    <nav aria-label="Pagination" className="mt-5 flex flex-wrap items-center justify-between gap-2">
      <Action quiet disabled={list.page <= 1} onClick={() => list.setPage(list.page - 1)}>Previous</Action>
      <span className="text-sm text-secondary">Page {list.page} of {pages}</span>
      <Action quiet disabled={list.page >= pages} onClick={() => list.setPage(list.page + 1)}>Next</Action>
    </nav>
  )
}

export function Rows({ values }) {
  return <dl className="grid gap-4 sm:grid-cols-2">{values.map(([label, value]) => (
    <div className="min-w-0" key={label}>
      <dt className="text-xs font-semibold text-secondary">{label}</dt>
      <dd className="mt-1 text-sm wrap-anywhere">{value || '—'}</dd>
    </div>
  ))}</dl>
}
