import { Ban, ChevronRight, Phone, History, ListFilter, Plus, Search, Trash2, UserRound, UserRoundCheck, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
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
  batchId: z.string().min(1, 'Select a room.'),
})

export function AddStudent({ path, onSaved, onGrades, onCreate, initialBatchId = '' }) {
  const grades = useResource(`${path}/grades`)
  const classes = useCatalog(`${path}/class-options?regularOnly=true`)
  const initialRoom = classes.data?.find((room) => room._id === initialBatchId && grades.data?.includes(room.className))

  return <Resource resource={grades}>
    {grades.data?.length ? <Resource resource={classes}>
      <StudentEnrollmentForm path={path} grades={grades.data} rooms={classes.data ?? []}
        initialRoom={initialRoom} onSaved={onSaved} onCreate={onCreate} />
    </Resource> : <Panel>
      <p className="mb-3 text-sm text-secondary">Save the classes you teach before adding students.</p>
      <Action onClick={onGrades}>Add classes</Action>
    </Panel>}
  </Resource>
}

function StudentEnrollmentForm({ path, grades, rooms, initialRoom, onSaved, onCreate }) {
  const [credentials, setCredentials] = useState(null)
  const [grade, setGrade] = useState(initialRoom?.className ?? '')
  const { register, control, setValue, submit, formState: { errors, isSubmitting } } = useSaveForm({
    defaults: { name: '', mobile: '', batchId: initialRoom?._id ?? '' }, schema, path: `${path}/students`,
    onSaved: (saved) => {
      if (saved.credentials) setCredentials({ ...saved.credentials, restored: saved.restored })
      else onSaved()
    },
    message: 'Student added.',
  })
  const selectedId = useWatch({ control, name: 'batchId' })
  const matchingRooms = grade ? rooms.filter((room) => room.className === grade) : []
  const selected = matchingRooms.find(({ _id }) => _id === selectedId)
  const options = [
    { value: '', label: 'Select a room' },
    ...matchingRooms.map(({ _id, name }) => ({ value: _id, label: name })),
  ]

  function changeGrade(event) {
    const next = event.target.value
    const matches = rooms.filter((room) => next && room.className === next)
    setGrade(next)
    setValue('batchId', matches.length === 1 ? matches[0]._id : '', { shouldDirty: true })
  }

  return <>
    <Panel>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Student name" {...register('name')} error={errors.name?.message} required />
        <Field label="Phone number" type="tel" inputMode="numeric" {...register('mobile')} error={errors.mobile?.message} required />
        <Field id="student-grade" label="Class" value={grade} onChange={changeGrade} required
          options={[{ value: '', label: 'Select a class' }, ...grades.map((label) => ({ value: label, label }))]} />
        {grade && (matchingRooms.length ? <Field label="Room" {...register('batchId')} value={selectedId}
          options={options} error={errors.batchId?.message} required /> : <div className="space-y-2">
          <p role="status" className="text-sm text-secondary">No active regular room for {grade}. Create or activate a room to enroll students.</p>
          <Action type="button" onClick={onCreate}>Create room</Action>
        </div>)}
        {selected && <div aria-live="polite" className="rounded-xl bg-primary-light px-3 py-2 text-sm text-primary-dark">
          <p className="font-semibold">Monthly fee per student</p>
          <p className="text-lg font-bold">{currency.format(selected.monthlyFee ?? 0)}</p>
          <p>This month’s fee is due on the first day of next month.</p>
        </div>}
        {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
        <PrimaryButton type="submit" disabled={!selected || Boolean(credentials)} loading={isSubmitting} loadingLabel="Saving…">Add student</PrimaryButton>
      </form>
    </Panel>
    {credentials && <StudentLoginDialog credentials={credentials} onClose={onSaved} />}
  </>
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
  const [showFilters, setShowFilters] = useState(false)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState({ batchId: initialBatchId, feeStatus: initialFeeStatus })
  const [draftFilters, setDraftFilters] = useState(filters)
  const { batchId, feeStatus } = filters
  const filterDialog = useRef(null)
  const roster = Boolean(initialBatchId)
  const classes = useCatalog(showFilters && !roster ? `${path}/class-options` : null)
  const query = new URLSearchParams({ archived })
  if (!roster) query.set('page', page)
  if (search.trim()) query.set('search', search.trim())
  if (batchId) query.set('batchId', batchId)
  if (feeStatus) query.set('feeStatus', feeStatus)
  const url = `${path}/students?${query}`
  const pagedStudents = useResource(roster ? null : url)
  const enrolled = useCatalog(roster ? url : null)
  const students = roster ? enrolled : pagedStudents
  const [selectedId, setSelectedId] = useState(null)
  const [profileTab, setProfileTab] = useState('basic')
  const profile = useResource(profileView && selectedId ? `${path}/students?enrollmentId=${selectedId}&archived=${archived}` : null)
  const [saving, setSaving] = useState(false)
  const [credentials, setCredentials] = useState(null)
  const data = pagedStudents.data
  const items = roster ? enrolled.data : data?.items
  const total = roster ? items?.length : data?.total
  const filtered = Boolean((!roster && batchId) || feeStatus)
  const roomName = roster && items?.[0]?.batchId?.name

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

  function clearFilters() {
    setSearch('')
    setFilters({ batchId: initialBatchId, feeStatus: '' })
    setPage(1)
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

  return <section aria-labelledby="students-title" className="flex min-h-0 flex-1 flex-col">
    {actionsContainer && createPortal(<>
      {!roster && <button type="button" aria-label="Enrollment history" aria-pressed={archived} title="Enrollment history"
        className="inline-flex size-11 items-center justify-center text-secondary aria-pressed:text-primary focus-visible:outline-2 focus-visible:outline-primary"
        onClick={() => { setArchived(!archived); setPage(1) }}>
        <History size={21} aria-hidden="true" />
      </button>}
      {!archived && <Action onClick={onAdd} aria-label="Add new student"><Plus size={17} aria-hidden="true" /> Add New</Action>}
    </>, actionsContainer)}
    <div className="flex items-center gap-2">
      <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-surface px-3 focus-within:border-primary">
        <Search size={18} className="shrink-0 text-secondary" aria-hidden="true" />
        <input type="search" aria-label="Search by name or full phone number" placeholder="Name or full phone number"
          maxLength={100} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }}
          className="min-h-11 min-w-0 flex-1 bg-transparent text-sm text-heading outline-none" />
      </div>
      <button type="button" aria-label="Filter students" aria-expanded={showFilters} aria-haspopup="dialog" aria-controls="student-filters"
        className={`grid size-11 shrink-0 place-items-center rounded-xl border ${filtered ? 'border-primary bg-primary text-white' : 'border-border bg-surface text-primary-dark'}`}
        onClick={openFilters}>
        <ListFilter size={20} aria-hidden="true" />
      </button>
    </div>
    <div className="flex min-h-12 items-center gap-2">
      <h2 className="min-w-0 truncate text-sm font-bold text-heading">
        {roomName || (archived ? 'Enrollment history' : search.trim() || filtered ? 'Matching students' : 'All students')}
      </h2>
      <span role="status" className="rounded-full bg-primary-light px-2.5 py-1 text-xs font-bold tabular-nums text-primary-dark">
        {total ?? '…'}
      </span>
      {(filtered || search.trim()) && <button type="button" onClick={clearFilters}
        className="ml-auto min-h-11 shrink-0 px-2 text-xs font-bold text-primary-dark">Clear all</button>}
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
        {!roster && <Resource resource={classes}>
          <Field label="Class" value={draftFilters.batchId} onChange={(event) => setDraftFilters({ ...draftFilters, batchId: event.target.value })}
            options={[{ value: '', label: 'All classes' }, ...(classes.data ?? []).map(({ _id, name }) => ({ value: _id, label: name }))]} />
        </Resource>}
        <Field label="Fee status" value={draftFilters.feeStatus} onChange={(event) => setDraftFilters({ ...draftFilters, feeStatus: event.target.value })}
          options={[{ value: '', label: 'All fee statuses' }, { value: 'pending', label: 'Pending' },
            { value: 'paid', label: 'Paid' }, { value: 'current', label: 'Up to date' }, { value: 'no-fee', label: 'No fee' }]} />
        <div className="mt-auto">
          <PrimaryButton type="submit">Apply</PrimaryButton>
        </div>
      </form>
    </dialog>
    <div key={url} role="region" aria-label="Student enrollments" tabIndex={0}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-3 focus-visible:outline-primary">
      <Resource resource={students}>
        {items?.length ? <ul className="space-y-2.5">
          {items.map(({ _id, studentId, batchId: batch, batchName, monthlyFee, pendingFees,
            feeStatus: status = pendingFees > 0 ? 'pending' : monthlyFee > 0 ? 'current' : 'no-fee' }) => {
            const name = studentId?.name || 'Student unavailable'
            const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
            return <li key={_id}>
              <button type="button" onClick={() => { setSelectedId(_id); setProfileTab('basic'); onProfile() }}
                className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 rounded-2xl border border-border bg-surface p-3 text-left shadow-sm transition-colors hover:border-primary focus-visible:outline-primary">
                <span aria-hidden="true" className="grid size-11 place-items-center rounded-full bg-primary-light text-sm font-bold text-primary-dark">{initials}</span>
                <span className="min-w-0">
                  <span className="block font-bold text-heading wrap-anywhere">{name}</span>
                  <span className="mt-0.5 block text-xs text-secondary wrap-anywhere">{batch?.name ?? batchName ?? 'Class unavailable'}</span>
                </span>
                <ChevronRight size={18} className="text-secondary" aria-hidden="true" />
                <span className="col-span-full flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                  <span className="inline-flex items-center gap-1.5 text-sm tabular-nums text-secondary">
                    <Phone size={14} aria-hidden="true" />{studentId?.mobile ?? '—'}
                  </span>
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${feeBadges[status].color}`}>
                    {status === 'pending' ? `${currency.format(pendingFees)} pending` : feeBadges[status].label}
                  </span>
                </span>
              </button>
            </li>
          })}
        </ul> : <Panel className="text-center">
          <UserRound className="mx-auto mb-2 text-primary-dark" aria-hidden="true" />
          <p className="text-sm text-secondary">{search.trim() || filtered ? 'No matching students.' : archived ? 'No archived enrollments.' : 'No students enrolled yet.'}</p>
        </Panel>}
      </Resource>
      {!roster && <Pagination list={{ data, page, setPage }} />}
    </div>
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
