import { Ban, BookOpen, Check, ChevronRight, Ellipsis, KeyRound, ListFilter, MessageSquareText, Pencil, Phone, Plus, ReceiptText, Save, Search, Trash2, UserRound, UserRoundCheck, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useWatch } from 'react-hook-form'
import toast from 'react-hot-toast'
import { z } from 'zod'
import { Field } from '../../components/admin/fields.jsx'
import { batchCategory } from '../../components/batches/batchPolicy.js'
import { useSaveForm } from '../../components/admin/forms.js'
import { Action, Pagination, Panel, Resource } from '../../components/admin/ui.jsx'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { profileInitials } from '../../components/common/profileInitials.js'
import { studyFeedbackStatuses } from '../../components/common/studyFeedback.js'
import { useCatalog, useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'
import StudentActionDialog from './StudentActionDialog.jsx'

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
  className: z.string().min(1, 'Select a class.').max(80),
})

export function AddStudent({ path, grades, classes, onSaved, onGrades, onCreate, initialBatchId = '' }) {
  const rooms = classes.data?.filter((room) => batchCategory(room) === 'regular') ?? []
  const initialRoom = rooms.find((room) => room._id === initialBatchId && grades.data?.includes(room.className))

  if (grades.data?.length === 0) return <Panel>
    <p className="mb-3 text-sm text-secondary">Save the classes you teach before adding students.</p>
    <Action onClick={onGrades}>Add classes</Action>
  </Panel>

  return <StudentEnrollmentForm path={path} grades={grades} classes={classes} rooms={rooms}
    initialRoom={initialRoom} onSaved={onSaved} onCreate={onCreate} />
}

function StudentEnrollmentForm({ path, grades, classes, rooms, initialRoom, onSaved, onCreate }) {
  const [credentials, setCredentials] = useState(null)
  const initialGrade = initialRoom?.className ?? ''
  const setupLoading = grades.loading || classes.loading
  const setupError = grades.error ? grades : classes.error ? classes : null
  const { register, control, getValues, setValue, submit, formState: { errors, isSubmitting } } = useSaveForm({
    defaults: { name: '', mobile: '', className: initialGrade }, schema, path: `${path}/students`,
    onSaved: (saved) => setCredentials({
      studentName: getValues('name').trim(), loginId: getValues('mobile').trim(),
      ...saved.credentials, className: getValues('className'),
    }),
  })
  useEffect(() => {
    if (initialGrade && !getValues('className')) setValue('className', initialGrade)
  }, [initialGrade, getValues, setValue])

  const grade = useWatch({ control, name: 'className' })
  const matchingRooms = grade ? rooms.filter((room) => room.className === grade) : []
  const monthlyTotal = matchingRooms.reduce((total, room) => total + (room.monthlyFee ?? 0), 0)

  return <>
    <form onSubmit={submit} aria-labelledby="add-student-title" noValidate className="space-y-3 pb-20">
      <fieldset disabled={isSubmitting || Boolean(credentials)} className="min-w-0 space-y-3">
        <Panel className="space-y-4">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <span className="grid size-9 place-items-center rounded-xl bg-primary-light text-primary-dark">
              <UserRound size={18} aria-hidden="true" />
            </span>
            Student details
          </h2>
          <Field label="Student name" autoComplete="name" {...register('name')} error={errors.name?.message} required />
          <Field label="Phone number" type="tel" inputMode="numeric" autoComplete="tel-national"
            {...register('mobile')} error={errors.mobile?.message} required />
        </Panel>
        <Panel className="space-y-4">
          <h2 className="flex items-center gap-2 text-base font-bold">
            <span className="grid size-9 place-items-center rounded-xl bg-primary-light text-primary-dark">
              <BookOpen size={18} aria-hidden="true" />
            </span>
            Class assignment
          </h2>
          <Field label="Class" {...register('className')}
            error={errors.className?.message} required
            disabled={setupLoading || Boolean(setupError)}
            options={[{ value: '', label: setupLoading ? 'Loading classes…' : 'Select a class' },
              ...(grades.data ?? []).map((label) => ({ value: label, label }))]} />
          {setupError && <Resource resource={setupError} />}
          {!setupLoading && !setupError && grade && (matchingRooms.length ? (
            <div className="flex flex-wrap justify-between gap-2 rounded-xl bg-primary-light p-3 text-sm text-primary-dark">
              <span>Total monthly fee</span>
              <strong className="tabular-nums">{currency.format(monthlyTotal)}</strong>
            </div>
          ) : <div className="space-y-2 rounded-xl bg-background p-3">
            <p role="status" className="text-sm text-secondary">Enrollment is unavailable for {grade}.</p>
            <Action quiet onClick={onCreate}>Create room</Action>
          </div>)}
        </Panel>
        {errors.root && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{errors.root.message}</p>}
        <footer className="org-form-footer">
          <PrimaryButton type="submit" disabled={setupLoading || Boolean(setupError) || matchingRooms.length === 0 || Boolean(credentials)}
            loading={isSubmitting} loadingLabel="Saving…">
            <Save size={16} aria-hidden="true" /> Save student
          </PrimaryButton>
        </footer>
      </fieldset>
    </form>
    {credentials && <StudentLoginDialog credentials={credentials} onClose={onSaved} />}
  </>
}

export function StudentLoginDialog({ credentials, onClose, title, reset = false }) {
  const dialog = useRef(null)
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])
  const { studentName, className, loginId, temporaryPassword } = credentials
  return <dialog ref={dialog} aria-labelledby="student-login-title" onClose={onClose}
    className="org-login-success fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-3xl bg-white p-6 text-center text-heading shadow-xl backdrop:bg-slate-950/50">
    <span className="mx-auto mb-4 grid size-16 place-items-center rounded-full bg-green-600 text-white ring-8 ring-green-100">
      <Check size={34} strokeWidth={3} aria-hidden="true" />
    </span>
    <h2 id="student-login-title" className="text-xl font-bold">{title ?? (className ? 'Student added successfully' : 'Student login created')}</h2>
    <p className="mt-1 text-sm text-secondary wrap-anywhere">{studentName}{className && <> &middot; {className}</>}</p>
    <dl className="my-4 divide-y divide-border rounded-2xl border border-border bg-background px-4 text-left">
      <div className="py-3">
        <dt className="text-xs font-medium text-secondary">User ID</dt>
        <dd className="mt-1 select-all font-mono text-lg font-semibold wrap-anywhere">{loginId}</dd>
      </div>
      {temporaryPassword && <div className="py-3">
        <dt className="text-xs font-medium text-secondary">Temporary password</dt>
        <dd className="mt-1 select-all font-mono text-lg font-semibold wrap-anywhere">{temporaryPassword}</dd>
      </div>}
    </dl>
    <p className="mb-5 text-sm text-secondary">{reset
      ? 'Share this temporary password privately before closing. The student will choose a new password at the next sign-in.'
      : temporaryPassword
      ? 'Share these details privately. The student will change the password at their next sign-in.'
      : 'This student already has an account. Their password stays the same.'}</p>
    <form method="dialog"><PrimaryButton type="submit">{reset ? 'Back to search' : 'Done'}</PrimaryButton></form>
  </dialog>
}

export default function Students({ path, classes, grades, page, setPage, onAdd, onChange, actionsContainer, profileView, onProfile, onBack, initialFeeStatus = '', initialBatchId = '' }) {
  const [showFilters, setShowFilters] = useState(false)
  const [search, setSearch] = useState('')
  const [className, setClassName] = useState('')
  const [filters, setFilters] = useState({ batchId: initialBatchId, feeStatus: initialFeeStatus })
  const [draftFilters, setDraftFilters] = useState(filters)
  const { batchId, feeStatus } = filters
  const filterDialog = useRef(null)
  const roster = Boolean(initialBatchId)
  const query = new URLSearchParams()
  if (!roster) query.set('page', page)
  if (search.trim()) query.set('search', search.trim())
  if (batchId) query.set('batchId', batchId)
  if (className) query.set('className', className)
  if (feeStatus) query.set('feeStatus', feeStatus)
  const url = `${path}/students?${query}`
  const pagedStudents = useResource(roster ? null : url)
  const enrolled = useCatalog(roster ? url : null)
  const students = roster ? enrolled : pagedStudents
  const [selectedEnrollment, setSelectedEnrollment] = useState(null)
  const [editingStudent, setEditingStudent] = useState(false)
  const [pendingAction, setPendingAction] = useState(null)
  const [profileTab, setProfileTab] = useState('basic')
  const profile = useResource(profileView && selectedEnrollment ? `${path}/students?enrollmentId=${selectedEnrollment._id}` : null)
  const [saving, setSaving] = useState(false)
  const [credentials, setCredentials] = useState(null)
  const data = pagedStudents.data
  const items = roster ? enrolled.data : data?.items
  const total = roster ? items?.length : data?.total
  const filtered = Boolean((!roster && batchId) || feeStatus)
  const roomName = roster && items?.[0]?.batchId?.name
  const classNames = [...new Set([...grades, ...(classes.data ?? []).map((room) => room.className).filter(Boolean)])]
  const matchingRooms = (classes.data ?? []).filter((room) => !className || room.className === className)

  function selectClass(next) {
    if (next === className) return
    setClassName(next)
    setFilters((current) => ({ ...current, batchId: '' }))
    setPage(1)
  }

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
    setClassName('')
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

  function changeStatus(student, action) {
    const url = `${path}/students/${student._id}`
    return action === 'delete' ? request(url, { method: 'delete' })
      : request(`${url}/status`, { method: 'patch', data: { status: action === 'block' ? 'BLOCKED' : 'ACTIVE' } })
  }

  function closeStudentAction(confirmed) {
    setPendingAction(null)
    if (!confirmed) return
    const { action } = pendingAction
    students.retry()
    onChange()
    if (action === 'delete') {
      toast.success('Student permanently deleted.')
      setSelectedEnrollment(null)
      setPage(1)
      onBack()
    } else {
      toast.success(action === 'block' ? 'Student blocked.' : 'Student unblocked.')
      setSelectedEnrollment({
        ...selected,
        studentId: { ...selected.studentId, status: action === 'block' ? 'BLOCKED' : 'ACTIVE' },
      })
      profile.retry()
    }
  }

  function openProfile(enrollment) {
    setEditingStudent(false)
    setSelectedEnrollment(enrollment)
    setProfileTab('basic')
    onProfile()
  }

  const selected = profile.data ? profile.data.items[0] : profile.error ? null : selectedEnrollment

  if (profileView) return <section aria-labelledby="student-profile-title" className="space-y-3 pt-2">
    {selected ? editingStudent ? <EditStudentForm key={selected._id} path={path} enrollment={selected} classes={classes} grades={grades}
      onCancel={() => setEditingStudent(false)} onSaved={(updated) => {
        const sameRoom = updated._id === selected._id
        setSelectedEnrollment(sameRoom ? { ...selected, ...updated } : updated)
        setEditingStudent(false)
        students.retry()
        if (sameRoom) profile.retry()
        onChange()
      }} /> : <StudentDetails enrollment={selected} saving={saving} profile={profile} onEdit={() => setEditingStudent(true)}
      recordPayment={recordPayment} enableLogin={enableLogin} onAction={(student, action) => setPendingAction({ student, action })}
      tab={profileTab} setTab={setProfileTab} path={path} onFeedbackSaved={profile.retry} />
      : <Resource resource={profile}>
        <Panel><p className="text-sm text-secondary">Student enrollment is unavailable.</p></Panel>
      </Resource>}
    {pendingAction && <StudentActionDialog {...pendingAction} onConfirm={changeStatus} onClose={closeStudentAction} />}
    {credentials && <StudentLoginDialog credentials={credentials} onClose={() => setCredentials(null)} />}
  </section>

  return <section aria-labelledby="students-title" className="flex min-h-0 flex-1 flex-col">
    {actionsContainer && createPortal(
      <Action onClick={onAdd} aria-label="Add new student"><Plus size={17} aria-hidden="true" /> Add New</Action>,
      actionsContainer,
    )}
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
        {roomName || (search.trim() || filtered ? 'Matching students' : 'All students')}
      </h2>
      <span role="status" className="rounded-full bg-primary-light px-2.5 py-1 text-xs font-bold tabular-nums text-primary-dark">
        {total ?? '…'}
      </span>
      {(filtered || className || search.trim()) && <button type="button" onClick={clearFilters}
        className="ml-auto min-h-11 shrink-0 px-2 text-xs font-bold text-primary-dark">Clear all</button>}
    </div>
    {!roster && classNames.length > 0 && <div role="group" aria-label="Filter students by class"
      className="mb-3 flex shrink-0 gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {['', ...classNames].map((label) => <button key={label} type="button"
        aria-pressed={className === label} onClick={() => selectClass(label)}
        className="min-h-9 shrink-0 rounded-full border border-border bg-surface px-3 text-xs font-semibold whitespace-nowrap text-secondary hover:bg-primary-light focus-visible:outline-2 focus-visible:outline-primary aria-pressed:border-primary-dark aria-pressed:bg-primary-dark aria-pressed:text-white">
        {label || 'All classes'}
      </button>)}
    </div>}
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
        {!roster && <>
          <Field label="Room" value={draftFilters.batchId} disabled={classes.loading || Boolean(classes.error)}
            onChange={(event) => setDraftFilters({ ...draftFilters, batchId: event.target.value })}
            options={[{ value: '', label: classes.loading ? 'Loading rooms…' : 'All rooms' },
              ...matchingRooms.map(({ _id, name }) => ({ value: _id, label: name }))]} />
          {classes.error && <Resource resource={classes} />}
        </>}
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
          {items.map((enrollment) => {
            const { _id, studentId, batchId: batch, monthlyFee, pendingFees,
              feeStatus: status = pendingFees > 0 ? 'pending' : monthlyFee > 0 ? 'current' : 'no-fee' } = enrollment
            const name = studentId?.name || 'Student unavailable'
            const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()
            return <li key={_id}>
              <button type="button" onClick={() => openProfile(enrollment)}
                className="grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 rounded-2xl border border-border bg-surface p-3 text-left shadow-sm transition-colors hover:border-primary focus-visible:outline-primary">
                <span aria-hidden="true" className="grid size-11 place-items-center rounded-full bg-primary-light text-sm font-bold text-primary-dark">{initials}</span>
                <span className="min-w-0">
                  <span className="block font-bold text-heading wrap-anywhere">{name}</span>
                  <span className="mt-0.5 block text-xs text-secondary wrap-anywhere">{batch?.className || 'Class unavailable'}</span>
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
          <p className="text-sm text-secondary">{search.trim() || filtered || className ? 'No matching students.' : 'No students enrolled yet.'}</p>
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

const editStudentSchema = schema.pick({ name: true }).extend({
  mobile: z.string().trim().transform((value) => value.replace(/[ ()-]/g, ''))
    .pipe(z.string().regex(/^\+?\d{7,15}$/, 'Enter a valid phone number.')),
  className: z.string(),
  batchId: z.string(),
})

function EditStudentForm({ path, enrollment, classes, grades, onCancel, onSaved }) {
  const { studentId: student, batchId: currentRoom } = enrollment
  const currentClass = currentRoom?.className ?? ''
  const currentRoomId = currentRoom?._id ?? ''
  const { register, control, setValue, submit, formState: { errors, isDirty, isSubmitting } } = useSaveForm({
    schema: editStudentSchema,
    defaults: { name: student.name, mobile: student.mobile ?? '', className: currentClass, batchId: currentRoomId },
    path: `${path}/students/enrollments/${enrollment._id}`,
    method: 'patch',
    payload: ({ className, batchId, ...details }) =>
      batchId && batchId !== currentRoomId ? { ...details, room: { className, batchId } } : details,
    onSaved,
    message: 'Student updated.',
  })
  const [grade, roomId] = useWatch({ control, name: ['className', 'batchId'] })
  const rooms = (classes.data ?? []).filter((room) => batchCategory(room) === 'regular' && room.className === grade)
  if (grade === currentClass && currentRoomId && !rooms.some(({ _id }) => _id === currentRoomId)) rooms.unshift(currentRoom)
  const classNames = [...new Set([...grades, currentClass].filter(Boolean))]
  const roomChanged = roomId && roomId !== currentRoomId
  const invalidRoom = Boolean(grade && currentRoomId && !roomId)
    || ((grade !== currentClass || roomChanged) && !rooms.some(({ _id }) => _id === roomId))

  return <Panel className="space-y-3">
    <h2 className="text-lg font-bold">Edit student</h2>
    <form onSubmit={invalidRoom ? (event) => event.preventDefault() : submit} noValidate className="space-y-3">
      <Field label="Student name" autoComplete="name" {...register('name')} error={errors.name?.message} required />
      <Field label="Phone number" type="tel" inputMode="tel" autoComplete="tel" {...register('mobile')} error={errors.mobile?.message} required />
      <Field label="Class" {...register('className', {
        onChange: (event) => setValue('batchId', event.target.value === currentClass ? currentRoomId : '', { shouldDirty: true }),
      })} disabled={classes.loading || Boolean(classes.error) || isSubmitting}
        options={[{ value: '', label: classes.loading ? 'Loading classes…' : 'Choose a class' },
          ...classNames.map((label) => ({ value: label, label }))]} />
      {grade && <Field label="Room" {...register('batchId')} value={roomId}
        disabled={classes.loading || Boolean(classes.error) || isSubmitting}
        options={[{ value: '', label: 'Choose a room' }, ...rooms.map(({ _id, name }) => ({ value: _id, label: name }))]} />}
      {classes.error && <Resource resource={classes} />}
      {roomChanged && !invalidRoom && <p className="text-sm text-secondary">This moves the selected enrollment. Past fees stay with the original room.</p>}
      {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
      <div className="grid grid-cols-[1fr_2fr] gap-2">
        <Action quiet disabled={isSubmitting} onClick={onCancel}>Cancel</Action>
        <Action type="submit" disabled={!isDirty || isSubmitting || invalidRoom}>
          {isSubmitting ? 'Saving…' : 'Save student'}
        </Action>
      </div>
    </form>
  </Panel>
}

const profileSections = [
  { value: 'basic', label: 'Details', Icon: UserRound },
  { value: 'fees', label: 'Fees', Icon: ReceiptText },
  { value: 'feedback', label: 'Feedback', Icon: MessageSquareText },
]

function StudentActions({ blocked, disabled, onEdit, onAction }) {
  const menu = useRef(null)
  const trigger = useRef(null)

  function close() {
    menu.current.open = false
    trigger.current.focus()
  }

  return <details ref={menu} className="relative shrink-0 self-start"
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) menu.current.open = false }}
    onKeyDown={(event) => { if (event.key === 'Escape' && menu.current.open) close() }}>
    <summary ref={trigger} aria-label="Student actions" aria-disabled={disabled}
      onClick={(event) => { if (disabled) event.preventDefault() }}
      className="grid size-11 cursor-pointer list-none place-items-center rounded-xl bg-white/15 text-white hover:bg-white/25 focus-visible:outline-2 aria-disabled:opacity-50 [&::-webkit-details-marker]:hidden">
      <Ellipsis size={22} className="rotate-90" aria-hidden="true" />
    </summary>
    <div className="absolute top-full right-0 z-30 mt-1 w-44 rounded-xl border border-border bg-surface p-1 shadow-lg">
      <button type="button" disabled={disabled} className="org-menu-action w-full text-left disabled:opacity-50" onClick={() => { close(); onEdit() }}>
        <Pencil size={16} aria-hidden="true" /> Edit student
      </button>
      <button type="button" aria-haspopup="dialog" disabled={disabled} className="org-menu-action w-full text-left disabled:opacity-50"
        onClick={() => { close(); onAction(blocked ? 'unblock' : 'block') }}>
        {blocked ? <UserRoundCheck size={16} aria-hidden="true" /> : <Ban size={16} aria-hidden="true" />}
        {blocked ? 'Unblock student' : 'Block student'}
      </button>
      <button type="button" aria-haspopup="dialog" disabled={disabled} className="org-menu-action w-full text-left text-red-700! disabled:opacity-50"
        onClick={() => { close(); onAction('delete') }}>
        <Trash2 size={16} aria-hidden="true" /> Delete student
      </button>
    </div>
  </details>
}

function StudentDetails({ enrollment, saving, profile, onEdit, recordPayment, enableLogin, onAction, tab, setTab, path, onFeedbackSaved }) {
  const { _id, studentId, batchId, batchName, monthlyFee, pendingFees, feeHistory = [] } = enrollment
  const name = studentId?.name ?? 'Student unavailable'
  const blocked = studentId?.status === 'BLOCKED'
  const canManage = studentId && studentId.status !== 'DELETED'
  const actionDisabled = saving || profile.loading
  const status = { ACTIVE: 'Active', BLOCKED: 'Blocked', DELETED: 'Deleted' }[studentId?.status]
  const details = [
    { label: 'Phone', value: studentId?.mobile ?? 'Unavailable', Icon: Phone },
    { label: 'Room', value: batchId?.name ?? batchName ?? 'Unavailable', Icon: BookOpen },
    { label: 'Student login', value: studentId?.userId ? 'Enabled' : 'Not enabled', Icon: KeyRound },
  ]

  return <div className="space-y-3">
    <header className="org-profile-hero flex items-center gap-3 rounded-3xl p-4 text-white sm:p-5">
      <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/15 text-xl font-bold ring-1 ring-white/25" aria-hidden="true">
        {profileInitials(studentId?.name) || <UserRound size={26} />}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="text-xl leading-tight font-bold wrap-anywhere">{name}</h2>
        {batchId?.className && <p className="mt-1 text-sm text-white/90 wrap-anywhere">{batchId.className}</p>}
        {status && <span className="mt-2 inline-flex rounded-full bg-white/15 px-2 py-0.5 text-xs font-semibold">{status}</span>}
      </div>
      {canManage && <StudentActions blocked={blocked} disabled={actionDisabled} onEdit={onEdit}
        onAction={(action) => onAction(studentId, action)} />}
    </header>
    <div role="group" aria-label="Profile sections" className="grid grid-cols-3 gap-1 rounded-2xl border border-border bg-surface p-1">
      {profileSections.map(({ value, label, Icon }) => <button key={value} type="button"
        aria-pressed={tab === value} onClick={() => setTab(value)}
        className="flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl px-1 text-xs font-semibold text-secondary hover:bg-primary-light aria-pressed:bg-primary-dark aria-pressed:text-white">
        <Icon size={15} className="shrink-0" aria-hidden="true" /> {label}
      </button>)}
    </div>
    {tab === 'basic' ? <Panel className="space-y-3">
      <dl className="divide-y divide-border">
        {details.map(({ label, value, Icon }) => <div key={label} className="relative min-h-14 py-3 pl-12">
          <dt className="text-xs font-medium text-secondary">
            <span className="absolute top-1/2 left-0 grid size-9 -translate-y-1/2 place-items-center rounded-xl bg-primary-light text-primary-dark">
              <Icon size={17} aria-hidden="true" />
            </span>
            {label}
          </dt>
          <dd className="text-sm font-semibold wrap-anywhere">{value}</dd>
        </div>)}
      </dl>
      {canManage && !studentId.userId && !blocked &&
        <Action quiet disabled={actionDisabled} onClick={() => enableLogin(studentId._id)}>Enable student login</Action>}
    </Panel> : tab === 'feedback' ? <Panel>
      {profile.loading ? <p role="status" className="text-sm text-secondary">Loading feedback…</p> : canManage
        ? <StudyFeedbackForm key={studentId._id} path={path} student={studentId} onSaved={onFeedbackSaved} />
        : <p className="text-sm text-secondary">Feedback is unavailable for this student.</p>}
    </Panel> : <Panel className="space-y-3">
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-primary-light p-3">
          <dt className="text-xs text-secondary">Monthly fee</dt>
          <dd className="mt-1 font-bold wrap-anywhere">{currency.format(monthlyFee ?? 0)}</dd>
        </div>
        <div className="rounded-xl bg-background p-3">
          <dt className="text-xs text-secondary">Pending fees</dt>
          <dd className={`mt-1 font-bold wrap-anywhere ${pendingFees > 0 ? 'text-red-700' : ''}`}>{pendingFees == null ? '—' : currency.format(pendingFees)}</dd>
        </div>
      </dl>
      {profile.loading ? <p role="status" className="text-sm text-secondary">Loading monthly fees…</p>
        : feeHistory.length ? <ul aria-label="Monthly fees" className="divide-y divide-border">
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
              {fee.status === 'pending' && <Action quiet disabled={actionDisabled}
                onClick={() => recordPayment(_id, studentId?.name ?? 'this student', fee)}>
                Record payment
              </Action>}
            </li>
          })}
        </ul> : <p className="text-sm text-secondary">No monthly fees to show.</p>}
    </Panel>}
  </div>
}
