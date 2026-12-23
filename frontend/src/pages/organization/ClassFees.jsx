import { ChevronRight, GraduationCap, Search } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { profileInitials } from '../../components/common/profileInitials.js'
import { Panel, Resource } from '../../components/admin/ui.jsx'
import { useBillingMonthChange } from '../../hooks/useBillingMonthChange.js'
import { useCatalog, useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const monthFormat = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const monthLabel = (month) => monthFormat.format(new Date(month + '-01T00:00:00Z'))

function FeeRoster({ path, className, onChanged }) {
  const roster = useCatalog(`${path}/students?feeHistory=true&className=${encodeURIComponent(className)}`, { revalidate: true })
  const [search, setSearch] = useState('')
  const [recorded, setRecorded] = useState(new Set())
  const [period, setPeriod] = useState('')
  const [saving, setSaving] = useState(null)
  useBillingMonthChange(() => {
    setPeriod('')
    roster.retry()
  })

  const students = (roster.data ?? []).filter((student) => student.name)
    .sort((a, b) => a.name.localeCompare(b.name))
  const entries = students.flatMap((student) => student.feeHistory)
  const months = [...new Set(entries.map((fee) => fee.billingMonth))].sort().reverse()
  const month = period || months[0]
  const lastPending = months.find((key) => key < month && students.some((student) =>
    !recorded.has(student._id + ':' + key) &&
    student.feeHistory.some((fee) => fee.billingMonth === key && fee.status === 'pending')))

  const rows = students.map((student) => {
    const fee = student.feeHistory.find((item) => item.billingMonth === month)
    const paid = fee?.status === 'paid' || recorded.has(student._id + ':' + month)
    return { student, fee, paid }
  })
  const paidCount = rows.filter(({ paid }) => paid).length
  const pendingCount = rows.filter(({ fee, paid }) => !paid && fee?.status === 'pending').length
  const visible = rows.filter(({ student }) => student.name.toLowerCase().includes(search.trim().toLowerCase()))

  async function record(student, fee) {
    if (saving || fee.status !== 'pending') return
    if (!window.confirm(`Record ${money.format(fee.amount)} received from ${student.name} for ${monthLabel(month)}?`)) return
    setSaving(student._id)
    try {
      await request(`${path}/students/${student._id}/payments`, { method: 'post', data: { billingMonth: month } })
      toast.success('Payment recorded.')
      setRecorded((previous) => new Set(previous).add(student._id + ':' + month))
      onChanged()
    } catch (error) {
      toast.error(error.message)
      if (error.status === 409) roster.retry()
    } finally {
      setSaving(null)
    }
  }

  return <section className="space-y-3">
    <h2 className="text-xl font-bold wrap-anywhere">{className}</h2>
    <Resource resource={roster} empty={!students.length}>
      <div className="space-y-3 rounded-2xl border border-emerald-100 bg-white p-3 shadow-sm">
        {months.length > 0 && <label className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold">
          Billing month
          <select className="min-h-11 max-w-full rounded-xl border border-border bg-background px-3 font-bold"
            value={month} disabled={Boolean(saving)} onChange={(event) => setPeriod(event.target.value)}>
            {months.map((value) => <option key={value} value={value}>{monthLabel(value)}</option>)}
          </select>
        </label>}
        <div className="grid grid-cols-3 gap-2 text-center text-xs font-semibold" aria-live="polite">
          <p className="rounded-xl bg-indigo-50 py-2 text-indigo-900"><strong className="block text-lg">{rows.length}</strong>Students</p>
          <p className="rounded-xl bg-emerald-50 py-2 text-emerald-900"><strong className="block text-lg">{paidCount}</strong>Paid</p>
          <p className="rounded-xl bg-amber-50 py-2 text-amber-900"><strong className="block text-lg">{pendingCount}</strong>Pending</p>
        </div>
        {rows.some(({ fee }) => fee?.status === 'upcoming') &&
          <p className="text-xs text-secondary">Fees become due after the billing month ends.</p>}
        {lastPending && <button type="button" disabled={Boolean(saving)} onClick={() => setPeriod(lastPending)}
          className="min-h-11 w-full rounded-xl bg-amber-50 px-3 text-sm font-semibold text-amber-900">
          View pending fees for {monthLabel(lastPending)}
        </button>}
      </div>
      <label className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-white px-3 focus-within:ring-2 focus-within:ring-emerald-600">
        <Search size={18} className="shrink-0 text-secondary" aria-hidden="true" />
        <input type="search" placeholder="Search students" aria-label="Search students" value={search}
          onChange={(event) => setSearch(event.target.value)} className="min-w-0 flex-1 bg-transparent py-2 outline-none" />
      </label>
      {!visible.length && <p role="status" className="py-4 text-center text-sm text-secondary">No matching students.</p>}
      <ul aria-label="Student payments" className="space-y-2">
        {visible.map(({ student, fee, paid }) => {
          const pending = !paid && fee?.status === 'pending'
          const status = saving === student._id ? 'Saving...' : paid ? 'Paid' : pending ? 'Pending' : fee ? 'Upcoming' : 'No fee'
          return <li key={student._id}>
            <label className="flex min-h-20 items-center gap-2 rounded-2xl border border-border bg-white p-3 shadow-sm has-[:enabled]:cursor-pointer has-[:enabled]:hover:border-emerald-400 min-[390px]:gap-3">
              <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-full bg-indigo-50 text-sm font-bold text-indigo-800 max-[350px]:hidden">
                {profileInitials(student.name)}
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block text-sm wrap-anywhere">{student.name}</strong>
                <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${paid ? 'bg-green-600 text-white'
                  : pending ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-600'}`}>{status}</span>
              </span>
              {fee && <span className="max-w-[35%] text-sm font-bold tabular-nums wrap-anywhere">{money.format(fee.amount)}</span>}
              <span className="relative inline-flex shrink-0 items-center">
                <input type="checkbox" role="switch" aria-label={`Fee paid for ${student.name}`}
                  checked={paid} disabled={Boolean(saving) || !pending} onChange={() => record(student, fee)}
                  className="peer sr-only" />
                <span aria-hidden="true" className="h-7 w-12 rounded-full bg-slate-400 transition-colors peer-checked:bg-green-600 peer-disabled:opacity-70 peer-checked:peer-disabled:opacity-100 peer-focus-visible:ring-2 peer-focus-visible:ring-green-700 peer-focus-visible:ring-offset-2" />
                <span aria-hidden="true" className="absolute left-1 size-5 rounded-full bg-white shadow-sm motion-safe:transition-transform peer-checked:translate-x-5" />
              </span>
            </label>
          </li>
        })}
      </ul>
    </Resource>
  </section>
}

export default function ClassFees({ path, onChanged }) {
  const classes = useResource(path + '/fees/classes', { revalidate: true })
  const [params, setParams] = useSearchParams()
  const selected = params.get('feeClass')

  function openClass(name) {
    const next = new URLSearchParams(params)
    next.set('feeClass', name)
    setParams(next, { replace: true })
    window.scrollTo(0, 0)
  }

  if (selected) return <FeeRoster path={path} className={selected} onChanged={onChanged} />

  return <Resource resource={classes}>
    {!classes.data?.length && <Panel>No active classes yet.</Panel>}
    <nav aria-label="Fee classes" className="grid gap-3 pt-2">
      {classes.data?.map((className) =>
        <button key={className} type="button" onClick={() => openClass(className)}
          className="group flex w-full items-center gap-3 rounded-2xl border border-border bg-white p-3 text-left shadow-sm transition-colors hover:border-emerald-300 hover:bg-emerald-50/50 focus-visible:outline-2 focus-visible:outline-emerald-600">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 group-hover:bg-emerald-100">
            <GraduationCap size={25} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 font-bold wrap-anywhere">{className}</span>
          <ChevronRight size={20} className="mr-1 shrink-0 text-slate-400 group-hover:text-emerald-700" aria-hidden="true" />
        </button>)}
    </nav>
  </Resource>
}
