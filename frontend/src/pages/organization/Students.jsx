import { Ban, History, ListFilter, Plus, Search, Trash2, UserRound, UserRoundCheck, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { useWatch } from 'react-hook-form'
import toast from 'react-hot-toast'
import { z } from 'zod'
import { Field } from '../../components/admin/fields.jsx'
import { useSaveForm } from '../../components/admin/forms.js'
import { Action, Pagination, Panel, Resource } from '../../components/admin/ui.jsx'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { studyFeedbackStatuses } from '../../components/common/studyFeedback.js'
import { useCatalog, useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const monthFormat = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const monthLabel = (month) => monthFormat.format(new Date(`${month}-01T00:00:00Z`))
const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })
const dateLabel = (date) => dateFormat.format(new Date(`${date}T00:00:00Z`))

const feeBadges = {
  pending: { label: 'Pending', color: 'bg-red-100 text-red-800' },
  paid: { label: 'Paid', color: 'bg-green-100 text-green-800' },
  current: { label: 'Up to date', color: 'bg-yellow-100 text-yellow-900' },
  'no-fee': { label: 'No fee', color: 'bg-slate-100 text-slate-700' },
}

const schema = z.object({
  name: z.string().trim().min(1, 'Enter the student name.').max(120),
  mobile: z.string().trim().regex(/^\d{10}$/, 'Enter a 10-digit phone number.'),
  batchId: z.string().min(1, 'Select a class.'),
})

export function AddStudent({ path, onSaved, onClasses, initialBatchId = '' }) {
  const [credentials, setCredentials] = useState(null)
  const classes = useCatalog(`${path}/class-options?regularOnly=true`)
  const { register, control, submit, formState: { errors, isSubmitting } } = useSaveForm({
    defaults: { name: '', mobile: '', batchId: initialBatchId }, schema, path: `${path}/students`,
    onSaved: (saved) => {
      if (saved.credentials) setCredentials({ ...saved.credentials, restored: saved.restored })
      else onSaved()
    },
    message: 'Student added.',
  })
  const selectedId = useWatch({ control, name: 'batchId' })
  const selected = classes.data?.find(({ _id }) => _id === selectedId)
  const options = [
    { value: '', label: 'Select an active class' },
    ...(classes.data ?? []).map(({ _id, name }) => ({ value: _id, label: name })),
  ]

  return <section aria-labelledby="add-student-title">
    <Resource resource={classes}>
      {classes.data?.length ? <Panel>
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="Student name" {...register('name')} error={errors.name?.message} required />
          <Field label="Phone number" type="tel" inputMode="numeric" {...register('mobile')} error={errors.mobile?.message} required />
          <Field label="Class" {...register('batchId')} options={options} error={errors.batchId?.message} required />
          {selected && <div aria-live="polite" className="rounded-xl bg-primary-light px-3 py-2 text-sm text-primary-dark">
            <p className="font-semibold">Monthly fee per student</p>
            <p className="text-lg font-bold">{currency.format(selected.monthlyFee ?? 0)}</p>
            <p>This month’s fee is due on the first day of next month.</p>
          </div>}
          {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
          <PrimaryButton type="submit" disabled={Boolean(credentials)} loading={isSubmitting} loadingLabel="Saving…">Add student</PrimaryButton>
        </form>
      </Panel> : <Panel>
        <p className="mb-3 text-sm text-secondary">Create an active class before adding students.</p>
        <Action onClick={onClasses}>Go to Classes</Action>
      </Panel>}
    </Resource>
    {credentials && <StudentLoginDialog credentials={credentials} onClose={onSaved} />}
  </section>
}

function StudentLoginDialog({ credentials, onClose }) {
  const dialog = useRef(null)
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])
  return <dialog ref={dialog} className="org-sheet" aria-labelledby="student-login-title" onClose={onClose}>
    <h2 id="student-login-title" className="mb-2 text-lg font-bold">{credentials.restored ? 'Student login restored' : 'Student login created'}</h2>
    <p className="text-sm">{credentials.studentName}</p>
    <dl className="my-3 space-y-2 rounded-xl bg-white p-3 text-sm">
      <div><dt className="text-secondary">Login ID</dt><dd className="font-mono wrap-anywhere">{credentials.loginId}</dd></div>
      <div><dt className="text-secondary">Temporary password</dt><dd className="font-mono wrap-anywhere">{credentials.temporaryPassword}</dd></div>
    </dl>
    <p className="mb-3 text-sm text-secondary">Share these details privately. The student changes the password at first sign-in.</p>
    <form method="dialog"><Action type="submit">Done</Action></form>
  </dialog>
}

export default function Students({ path, page, setPage, onAdd, onChange, actionsContainer, profileView, onProfile, onBack, initialFeeStatus = '', initialBatchId = '' }) {
  const [archived, setArchived] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState({ batchId: initialBatchId, feeStatus: initialFeeStatus })
  const [draftFilters, setDraftFilters] = useState(filters)
  const { batchId, feeStatus } = filters
  const searchInput = useRef(null)
  const filterDialog = useRef(null)
  const classes = useCatalog(showFilters ? `${path}/class-options` : null)
  const query = new URLSearchParams({ page, archived })
  if (search.trim()) query.set('search', search.trim())
  if (batchId) query.set('batchId', batchId)
  if (feeStatus) query.set('feeStatus', feeStatus)
  const students = useResource(`${path}/students?${query}`)
  const [selectedId, setSelectedId] = useState(null)
  const [profileTab, setProfileTab] = useState('basic')
  const profile = useResource(profileView && selectedId ? `${path}/students?enrollmentId=${selectedId}&archived=${archived}` : null)
  const [saving, setSaving] = useState(false)
  const [credentials, setCredentials] = useState(null)
  const data = students.data

  function openFilters() {
    setDraftFilters(filters)
    filterDialog.current.showModal()
    setShowFilters(true)
  }

  function applyFilters(event) {
    event.preventDefault()
    setFilters(draftFilters)
    setPage(1)
    filterDialog.current.close()
  }

  function toggleSearch() {
    if (showSearch) {
      setShowSearch(false)
      if (search) {
        setSearch('')
        setPage(1)
      }
      return
    }

    flushSync(() => setShowSearch(true))
    searchInput.current?.focus({ preventScroll: true })
  }

  async function recordPayment(id, name, fee) {
    if (!window.confirm(`Record ${currency.format(fee.amount)} received from ${name} for ${monthLabel(fee.billingMonth)}?`)) return
    setSaving(true)
    try {
      await request(`${path}/students/${id}/payments`, { method: 'post', data: { billingMonth: fee.billingMonth } })
      toast.success('Payment recorded.')
      students.retry()
      profile.retry()
      onChange()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  async function enableLogin(studentId) {
    setSaving(true)
    try {
      setCredentials(await request(`${path}/students/${studentId}/login`, { method: 'post' }))
      students.retry()
      profile.retry()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  async function changeStatus(student, action) {
    const deleting = action === 'delete'
    if (deleting && !window.confirm(`Delete ${student.name}? Their login will be disabled and future fees will stop. Existing balances and payments will be kept.`)) return
    setSaving(true)
    try {
      const url = `${path}/students/${student._id}`
      if (deleting) {
        await request(url, { method: 'delete' })
        setPage(1)
      } else {
        await request(`${url}/status`, { method: 'patch', data: { status: action === 'block' ? 'BLOCKED' : 'ACTIVE' } })
      }
      toast.success(deleting ? 'Student deleted.' : action === 'block' ? 'Student blocked.' : 'Student unblocked.')
      students.retry()
      if (deleting) onBack()
      else profile.retry()
      onChange()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  const selected = profile.data?.items[0]

  if (profileView) return <section aria-labelledby="student-profile-title" className="mx-auto max-w-sm">
    <Resource resource={profile}>
      {selected ? <Panel>
        <StudentDetails enrollment={selected} archived={archived} saving={saving}
          recordPayment={recordPayment} enableLogin={enableLogin} changeStatus={changeStatus}
          tab={profileTab} setTab={setProfileTab} path={path} onFeedbackSaved={profile.retry} />
      </Panel> : <Panel><p className="text-sm text-secondary">Student enrollment is unavailable.</p></Panel>}
    </Resource>
    {credentials && <StudentLoginDialog credentials={credentials} onClose={() => setCredentials(null)} />}
  </section>

  return <section aria-labelledby="students-title">
    {actionsContainer && createPortal(<>
      <button type="button" aria-label="Enrollment history" aria-pressed={archived} title="Enrollment history"
        className="inline-flex size-11 items-center justify-center text-secondary aria-pressed:text-primary focus-visible:outline-2 focus-visible:outline-primary"
        onClick={() => { setArchived(!archived); setPage(1) }}>
        <History size={21} aria-hidden="true" />
      </button>
      {!archived && <Action onClick={onAdd} aria-label="Add new student"><Plus size={17} aria-hidden="true" /> Add New</Action>}
    </>, actionsContainer)}
    <div className="mb-2 flex items-center justify-end gap-1">
      {showSearch && <div className="min-w-0 flex-1">
        <input ref={searchInput} type="text" inputMode="search" aria-label="Search by name or full phone number" placeholder="Name or full phone number"
          maxLength={100} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }}
          className="min-h-11 w-full rounded-full border-0 bg-white px-4 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/40" />
      </div>}
      <button type="button" aria-label={showSearch ? 'Close search' : 'Search students'} aria-expanded={showSearch}
        className={`org-icon-button shrink-0 ${showSearch ? 'text-primary!' : ''}`}
        onClick={toggleSearch}>
        {showSearch ? <X size={20} aria-hidden="true" /> : <Search size={20} aria-hidden="true" />}
      </button>
      <button type="button" aria-label="Filter students" aria-expanded={showFilters} aria-haspopup="dialog" aria-controls="student-filters"
        className={`org-icon-button shrink-0 ${batchId || feeStatus ? 'text-primary!' : ''}`}
        onClick={openFilters}>
        <ListFilter size={20} aria-hidden="true" />
      </button>
    </div>
    <dialog ref={filterDialog} id="student-filters" className="org-student-filter-drawer" aria-labelledby="student-filters-title"
      onClose={() => setShowFilters(false)} onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close()
      }}>
      <form className="flex min-h-full flex-col gap-4 p-4" onSubmit={applyFilters}>
        <header className="flex items-center justify-between gap-2">
          <h2 id="student-filters-title" className="text-lg font-bold">Filter students</h2>
          <button type="button" className="org-icon-button" aria-label="Close filters" onClick={() => filterDialog.current.close()}>
            <X size={20} aria-hidden="true" />
          </button>
        </header>
        <Resource resource={classes}>
          <Field label="Class" value={draftFilters.batchId} onChange={(event) => setDraftFilters({ ...draftFilters, batchId: event.target.value })}
            options={[{ value: '', label: 'All classes' }, ...(classes.data ?? []).map(({ _id, name }) => ({ value: _id, label: name }))]} />
        </Resource>
        <Field label="Fee status" value={draftFilters.feeStatus} onChange={(event) => setDraftFilters({ ...draftFilters, feeStatus: event.target.value })}
          options={[{ value: '', label: 'All fee statuses' }, { value: 'pending', label: 'Pending' },
            { value: 'paid', label: 'Paid' }, { value: 'current', label: 'Up to date' }, { value: 'no-fee', label: 'No fee' }]} />
        <div className="mt-auto">
          <PrimaryButton type="submit">Apply</PrimaryButton>
        </div>
      </form>
    </dialog>
    <Resource resource={students}>
      {data?.items.length ? <div className="org-class-list overflow-x-auto">
        <table aria-label="Student enrollments" className="w-full text-left text-xs sm:text-sm">
          <thead className="border-b border-border bg-primary-light text-primary-dark">
            <tr>
              <th scope="col" className="px-2 py-3">Sl.</th>
              <th scope="col" className="px-2 py-3">Name</th>
              <th scope="col" className="px-2 py-3">Phone</th>
              <th scope="col" className="px-2 py-3">Fee Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.items.map(({ _id, studentId, batchId: batch, batchName, monthlyFee, pendingFees,
              feeStatus: status = pendingFees > 0 ? 'pending' : monthlyFee > 0 ? 'current' : 'no-fee' }, index) => <tr key={_id}>
              <td className="px-2 py-3">{(data.page - 1) * data.limit + index + 1}</td>
              <td className="px-2 py-3">
                <button type="button" className="text-left font-semibold text-primary-dark wrap-anywhere"
                  onClick={() => { setSelectedId(_id); setProfileTab('basic'); onProfile() }}>
                  {studentId?.name ?? 'Student unavailable'}
                </button>
                <span className="text-secondary wrap-anywhere"> · {batch?.name ?? batchName ?? 'Class unavailable'}</span>
              </td>
              <td className="px-2 py-3 whitespace-nowrap">{studentId?.mobile ?? '—'}</td>
              <td className="px-2 py-3">
                <span className={`inline-block rounded-full px-2 py-1 text-xs font-semibold ${feeBadges[status].color}`}>
                  {status === 'pending' ? `${currency.format(pendingFees)} pending` : feeBadges[status].label}
                </span>
              </td>
            </tr>)}
          </tbody>
        </table>
      </div> : <Panel><p className="text-sm text-secondary">
        {search.trim() || batchId || feeStatus ? 'No matching students.' : archived ? 'No archived enrollments.' : 'No students enrolled yet.'}
      </p></Panel>}
    </Resource>
    <Pagination list={{ data, page, setPage }} />
  </section>
}


function StudyFeedbackForm({ path, student, onSaved }) {
  const feedback = student.studyFeedback
  const [status, setStatus] = useState(feedback?.status ?? '')
  const [note, setNote] = useState(feedback?.note ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const changed = status !== (feedback?.status ?? '') || note.trim() !== (feedback?.note ?? '')
  const canSave = changed && Boolean(status || note.trim())

  async function save(event) {
    event.preventDefault()
    if (saving || !canSave) return
    setSaving(true)
    setError('')
    try {
      await request(`${path}/students/${student._id}/study-feedback`, {
        method: 'patch', data: {
          ...(status !== (feedback?.status ?? '') && { status: status || null }),
          ...(note.trim() !== (feedback?.note ?? '') && { note: note.trim() }),
        },
      })
      toast.success('Study feedback saved.')
      onSaved()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSaving(false)
    }
  }

  return <form onSubmit={save} className="space-y-3">
    <Field name="study-status" label="Study status (optional)" disabled={saving} value={status}
      onChange={(event) => setStatus(event.target.value)}
      options={[{ value: '', label: 'No status' }, ...Object.entries(studyFeedbackStatuses).map(([value, { label }]) => ({ value, label }))]} />
    <Field name="study-note" label="Note to student (optional)" multiline rows={4} maxLength={1000}
      disabled={saving} value={note} onChange={(event) => setNote(event.target.value)} />
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <Action type="submit" disabled={saving || !canSave}>
      {saving ? 'Saving…' : 'Save feedback'}
    </Action>
  </form>
}

function StudentDetails({ enrollment, archived, saving, recordPayment, enableLogin, changeStatus, tab, setTab, path, onFeedbackSaved }) {
  const { _id, studentId, batchId, batchName, monthlyFee, pendingFees, feeHistory = [] } = enrollment
  const blocked = studentId?.status === 'BLOCKED'
  const canManage = studentId && studentId.status !== 'DELETED'
  const blockLabel = blocked ? 'Unblock student' : 'Block student'
  const details = [
    ['Phone', studentId?.mobile ?? 'Unavailable'],
    ['Class', batchId?.name ?? batchName ?? 'Unavailable'],
    ['Account status', { ACTIVE: 'Active', BLOCKED: 'Blocked', DELETED: 'Deleted' }[studentId?.status] ?? 'Unavailable'],
    ['Enrollment', archived ? 'Archived' : 'Current'],
    ['Student login', studentId?.userId ? 'Enabled' : 'Not enabled'],
  ]

  return <div className="space-y-4">
    <div className="text-center">
      <span className="mx-auto mb-2 grid size-14 place-items-center rounded-full bg-primary-light text-primary-dark">
        <UserRound size={28} aria-hidden="true" />
      </span>
      <h2 className="text-xl font-bold wrap-anywhere">{studentId?.name ?? 'Student unavailable'}</h2>
      {canManage && <div className="mt-1 flex justify-center gap-1">
        <button type="button" aria-label={blockLabel} title={blockLabel} disabled={saving}
          className="org-icon-button text-amber-700! disabled:opacity-50"
          onClick={() => changeStatus(studentId, blocked ? 'unblock' : 'block')}>
          {blocked ? <UserRoundCheck size={19} aria-hidden="true" /> : <Ban size={19} aria-hidden="true" />}
        </button>
        <button type="button" aria-label="Delete student" title="Delete student" disabled={saving}
          className="org-icon-button text-red-700! disabled:opacity-50" onClick={() => changeStatus(studentId, 'delete')}>
          <Trash2 size={19} aria-hidden="true" />
        </button>
      </div>}
    </div>
    <div role="group" aria-label="Profile sections" className="flex gap-1 rounded-xl bg-primary-light p-1">
      {[['basic', 'Basic Details'], ['fees', 'Fees'], ['feedback', 'Feedback']].map(([value, label]) => <button key={value} type="button"
        aria-pressed={tab === value} onClick={() => setTab(value)}
        className="min-h-10 flex-1 rounded-lg px-2 text-sm font-semibold text-primary-dark aria-pressed:bg-white aria-pressed:shadow-sm">
        {label}
      </button>)}
    </div>
    {tab === 'basic' ? <>
      <dl className="divide-y divide-border">
        {details.map(([label, value]) => <div key={label} className="flex justify-between gap-3 py-2 text-sm">
          <dt className="text-secondary">{label}</dt>
          <dd className="text-right font-semibold wrap-anywhere">{value}</dd>
        </div>)}
      </dl>
      {canManage && !studentId.userId && !blocked && <Action quiet disabled={saving} onClick={() => enableLogin(studentId._id)}>Enable student login</Action>}
    </> : tab === 'feedback' ? (canManage
      ? <StudyFeedbackForm key={studentId._id} path={path} student={studentId} onSaved={onFeedbackSaved} />
      : <p className="text-sm text-secondary">Feedback is unavailable for this student.</p>) : <>
      <dl className="grid grid-cols-2 gap-3 rounded-xl bg-primary-light p-3 text-sm">
        <div><dt className="text-secondary">Monthly fee</dt><dd className="font-bold">{currency.format(monthlyFee ?? 0)}</dd></div>
        <div><dt className="text-secondary">Pending fees</dt>
          <dd className={pendingFees > 0 ? 'font-bold text-red-700' : 'font-bold'}>{currency.format(pendingFees ?? 0)}</dd>
        </div>
      </dl>
      {feeHistory.length ? <ul aria-label="Monthly fees" className="divide-y divide-border">
        {feeHistory.slice().reverse().map((fee) => {
          const badge = fee.status === 'upcoming'
            ? { label: 'Upcoming', color: feeBadges.current.color }
            : feeBadges[fee.status]
          return <li key={fee.billingMonth} className="space-y-2 py-3">
            <div className="flex items-start justify-between gap-2 text-sm">
              <div>
                <p className="font-semibold">{monthLabel(fee.billingMonth)}</p>
                {fee.status !== 'paid' && <p className="text-xs text-secondary">Due {dateLabel(fee.dueDate)}</p>}
              </div>
              <div className="text-right">
                <p className="font-semibold">{currency.format(fee.amount)}</p>
                <span className={`inline-block rounded-full px-2 py-1 text-xs font-semibold ${badge.color}`}>{badge.label}</span>
              </div>
            </div>
            {fee.status === 'pending' && <Action quiet disabled={saving}
              onClick={() => recordPayment(_id, studentId?.name ?? 'this student', fee)}>
              Record payment
            </Action>}
          </li>
        })}
      </ul> : <p className="text-sm text-secondary">No monthly fees to show.</p>}
    </>}
  </div>
}
