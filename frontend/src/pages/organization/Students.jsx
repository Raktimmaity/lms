import { ArrowLeft, Plus, UsersRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useWatch } from 'react-hook-form'
import toast from 'react-hot-toast'
import { z } from 'zod'
import { Field } from '../../components/admin/fields.jsx'
import { useSaveForm } from '../../components/admin/forms.js'
import { Action, Pagination, Panel, Resource } from '../../components/admin/ui.jsx'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { useCatalog, useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const monthFormat = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const monthLabel = (month) => monthFormat.format(new Date(`${month}-01T00:00:00Z`))
const dateFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })
const dateLabel = (date) => dateFormat.format(new Date(`${date}T00:00:00Z`))

const schema = z.object({
  name: z.string().trim().min(1, 'Enter the student name.').max(120),
  mobile: z.string().trim().refine((value) => /^\+?\d{7,15}$/.test(value.replace(/[ ()-]/g, '')), 'Enter a valid phone number.'),
  batchId: z.string().min(1, 'Select a class.'),
})

export function AddStudent({ path, onSaved, onCancel, onClasses }) {
  const [credentials, setCredentials] = useState(null)
  const classes = useCatalog(`${path}/class-options`)
  const { register, control, submit, formState: { errors, isSubmitting } } = useSaveForm({
    defaults: { name: '', mobile: '', batchId: '' }, schema, path: `${path}/students`,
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
    ...(classes.data ?? []).map(({ _id, name, batchCode }) => ({ value: _id, label: `${name} (${batchCode})` })),
  ]

  return <section aria-labelledby="add-student-title">
    <button type="button" onClick={onCancel} className="flex min-h-11 items-center gap-2 px-1 text-sm font-semibold text-primary-dark">
      <ArrowLeft size={16} aria-hidden="true" /> Students
    </button>
    <h1 id="add-student-title" className="mb-3 px-1 text-xl font-bold">Add student</h1>
    <Resource resource={classes}>
      {classes.data?.length ? <Panel>
        <form onSubmit={submit} noValidate className="space-y-4">
          <Field label="Student name" {...register('name')} error={errors.name?.message} required />
          <Field label="Phone number" type="tel" inputMode="tel" {...register('mobile')} error={errors.mobile?.message} required />
          <Field label="Class" {...register('batchId')} options={options} error={errors.batchId?.message} required />
          {selected && <div aria-live="polite" className="rounded-xl bg-primary-light px-3 py-2 text-sm text-primary-dark">
            <p className="font-semibold">Monthly fee per student</p>
            <p className="text-lg font-bold">{currency.format(selected.monthlyFee ?? 0)}</p>
            <p>This month’s fee is due on the first day of next month.</p>
          </div>}
          {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <div className="min-w-32"><PrimaryButton type="submit" disabled={Boolean(credentials)} loading={isSubmitting} loadingLabel="Saving…">Add student</PrimaryButton></div>
            <Action quiet onClick={onCancel}>Cancel</Action>
          </div>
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

export default function Students({ path, page, setPage, onAdd, onChange }) {
  const [archived, setArchived] = useState(false)
  const students = useResource(`${path}/students?page=${page}&archived=${archived}`)
  const [saving, setSaving] = useState(false)
  const [credentials, setCredentials] = useState(null)
  const data = students.data

  async function recordPayment(id, name, fee) {
    if (!window.confirm(`Record ${currency.format(fee.amount)} received from ${name} for ${monthLabel(fee.billingMonth)}?`)) return
    setSaving(true)
    try {
      await request(`${path}/students/${id}/payments`, { method: 'post', data: { billingMonth: fee.billingMonth } })
      toast.success('Payment recorded.')
      students.retry()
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
      onChange()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  return <section aria-labelledby="students-title">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
      <h1 id="students-title" className="text-xl font-bold">Students</h1>
      <div className="flex flex-wrap gap-2">
        <Action quiet onClick={() => { setArchived(!archived); setPage(1) }}>{archived ? 'Current students' : 'Enrollment history'}</Action>
        {!archived && <Action onClick={onAdd}><Plus size={17} aria-hidden="true" /> Add student</Action>}
      </div>
    </div>
    <Resource resource={students}>
      {data?.items.length ? <>
        <p className="mb-2 px-1 text-xs font-medium text-secondary">Fee status for {monthLabel(data.billingMonth)}</p>
        <ul className="org-class-list">
          {data.items.map(({ _id, studentId, batchId, batchName, monthlyFee, pendingFees, nextFee }) => (
            <li key={_id} className="border-b border-violet-100 last:border-b-0">
              <div className="org-class-row flex-wrap">
                <span className="org-class-icon org-tone-blue"><UsersRound size={20} aria-hidden="true" /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold wrap-anywhere">{studentId?.name ?? 'Student unavailable'}</p>
                  {studentId?.status === 'BLOCKED' && <p className="text-xs font-semibold text-red-700">Blocked</p>}
                  {studentId?.status === 'DELETED' && <p className="text-xs text-secondary">Deleted student</p>}
                  {archived && studentId?.status === 'ACTIVE' && <p className="text-xs text-secondary">Previous enrollment</p>}
                  {studentId?.mobile && <p className="text-xs text-secondary">{studentId.mobile}</p>}
                  <p className="mt-1 text-xs font-medium wrap-anywhere">{batchId?.name ?? batchName ?? 'Class unavailable'}</p>
                </div>
                <div className="max-w-36 shrink-0 text-right">
                  <p className="text-sm font-bold text-primary-dark">{currency.format(monthlyFee)} / month</p>
                  <p className="text-xs text-secondary">{currency.format(pendingFees ?? 0)} pending</p>
                </div>
              </div>
              {nextFee && <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2 text-xs text-secondary">
                <span>{nextFee.payable ? 'Due since' : 'Next due'} {dateLabel(nextFee.dueDate)}</span>
                {nextFee.payable && <Action quiet disabled={saving} onClick={() => recordPayment(_id, studentId?.name ?? 'this student', nextFee)}>
                  Record {monthLabel(nextFee.billingMonth)} payment
                </Action>}
              </div>}
              {studentId && studentId.status !== 'DELETED' && <div className="flex flex-wrap gap-2 px-3 pb-2">
                {!studentId.userId && studentId.status !== 'BLOCKED' && <Action quiet disabled={saving} onClick={() => enableLogin(studentId._id)}>Enable student login</Action>}
                <Action quiet disabled={saving} onClick={() => changeStatus(studentId, studentId.status === 'BLOCKED' ? 'unblock' : 'block')}>
                  {studentId.status === 'BLOCKED' ? 'Unblock' : 'Block'}
                </Action>
                <Action quiet disabled={saving} onClick={() => changeStatus(studentId, 'delete')}>Delete</Action>
              </div>}
            </li>
          ))}
        </ul>
      </> : <Panel><p className="text-sm text-secondary">{archived ? 'No archived enrollments.' : 'No students enrolled yet.'}</p></Panel>}
    </Resource>
    <Pagination list={{ data, page, setPage }} />
    {credentials && <StudentLoginDialog credentials={credentials} onClose={() => setCredentials(null)} />}
  </section>
}
