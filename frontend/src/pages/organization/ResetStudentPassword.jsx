import { ChevronRight, KeyRound, Search, SearchX, ShieldCheck, UserRoundSearch } from 'lucide-react'
import { useState } from 'react'
import { Panel, Resource } from '../../components/admin/ui.jsx'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { profileInitials } from '../../components/common/profileInitials.js'
import { useCatalog } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'
import { StudentLoginDialog } from './Students.jsx'

function StudentIdentity({ student }) {
  return <>
    <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-full bg-primary-light text-sm font-bold text-primary-dark">{profileInitials(student.name)}</span>
    <span className="min-w-0 flex-1 wrap-anywhere">
      <strong className="block text-sm">{student.name}</strong>
      <span className="mt-1 block text-xs text-secondary tabular-nums">{student.mobile}</span>
      {student.classes.size > 0 && <span className="mt-1.5 flex flex-wrap gap-1">
        {[...student.classes].map((name) => <span key={name} className="rounded-md bg-primary-light px-2 py-0.5 text-xs font-semibold text-primary-dark">{name}</span>)}
      </span>}
    </span>
  </>
}

export default function ResetStudentPassword({ path }) {
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [credentials, setCredentials] = useState(null)
  const results = useCatalog(query ? path + '/students?search=' + encodeURIComponent(query) : null, { revalidate: true })
  const students = new Map()
  for (const { studentId: student, batchId } of results.data ?? []) {
    if (!student) continue
    if (!students.has(student._id)) students.set(student._id, { ...student, classes: new Set() })
    if (batchId?.className) students.get(student._id).classes.add(batchId.className)
  }

  async function reset() {
    if (saving || !selected || credentials) return
    setSaving(true)
    setError('')
    try {
      const login = await request(path + '/students/' + selected._id + '/reset-password', { method: 'post' })
      setCredentials(login)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSaving(false)
    }
  }

  return <section className="mx-auto max-w-lg space-y-4 pt-2 pb-5">
    <div className="overflow-hidden rounded-3xl border border-border bg-white shadow-sm">
      <div className="relative isolate overflow-hidden bg-linear-to-br from-indigo-800 to-violet-700 px-5 py-6 text-white">
        <ShieldCheck className="absolute -right-5 -bottom-6 -z-10 size-36 rotate-12 text-white/10" strokeWidth={1.25} aria-hidden="true" />
        <div className="flex items-center gap-2 text-sm font-medium text-indigo-100">
          <KeyRound size={17} aria-hidden="true" /> Student account
        </div>
        <h2 className="mt-2 text-2xl font-bold tracking-tight" aria-live="polite">{selected ? 'Confirm password reset' : 'Find a student'}</h2>
      </div>
      {!selected ? <form className="space-y-4 p-5" onSubmit={(event) => {
        event.preventDefault()
        if (query === input.trim()) results.retry()
        else setQuery(input.trim())
      }}>
        <div className="space-y-2">
          <label htmlFor="reset-student" className="block text-sm font-semibold">Student name or full phone number</label>
          <div className="flex items-center gap-2.5 rounded-xl border border-border bg-background px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
            <UserRoundSearch size={19} className="shrink-0 text-secondary" aria-hidden="true" />
            <input type="search" id="reset-student" placeholder="Enter name or number" maxLength={100}
              autoComplete="off" enterKeyHint="search" required value={input} onChange={(event) => {
                setInput(event.target.value)
                setQuery('')
              }} className="min-h-12 min-w-0 flex-1 bg-transparent text-base outline-none" />
          </div>
        </div>
        <PrimaryButton type="submit" disabled={!input.trim()} loading={results.loading} loadingLabel="Searching...">
          <Search size={18} aria-hidden="true" /> Search
        </PrimaryButton>
      </form> : <div className="space-y-4 p-5">
        <div className="flex items-center gap-3 rounded-2xl border border-border bg-background p-4">
          <StudentIdentity student={selected} />
        </div>
        <p className="text-sm leading-relaxed text-secondary">Resetting signs this student out on all devices. They will use a temporary password to sign in and choose a new one.</p>
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <button type="button" disabled={saving} onClick={() => { setSelected(null); setError('') }}
            className="rounded-xl border border-border text-sm font-semibold">Cancel</button>
          <PrimaryButton type="button" loading={saving} disabled={Boolean(credentials)} loadingLabel="Resetting..." onClick={reset}>Reset password</PrimaryButton>
        </div>
      </div>}
    </div>
    {!selected && !query && <p className="flex items-start gap-2 px-2 text-sm leading-relaxed text-secondary">
      <ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
      You can review the student details before resetting the password.
    </p>}
    {!selected && query && <Resource resource={results}>
      {!students.size ? <Panel className="space-y-2 text-center">
        <SearchX className="mx-auto text-secondary" aria-hidden="true" />
        <h3 role="status" className="font-bold">No students found</h3>
        <p className="text-sm text-secondary">Try part of the name or check the full phone number.</p>
      </Panel> : <h3 role="status" className="px-1 text-sm font-semibold">{students.size} {students.size === 1 ? 'student' : 'students'} found</h3>}
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-white shadow-sm empty:hidden">
        {[...students.values()].map((student) => {
          const unavailable = student.status !== 'ACTIVE' ? 'Inactive account' : !student.userId ? 'No login yet' : ''
          return <li key={student._id}>
            <button type="button" disabled={Boolean(unavailable)} onClick={() => { setSelected(student); window.scrollTo(0, 0) }}
              className="flex w-full items-center gap-3 p-4 text-left transition-colors enabled:hover:bg-background focus-visible:outline-offset-[-3px] focus-visible:outline-primary">
              <StudentIdentity student={student} />
              {unavailable ? <span className="text-xs text-secondary">{unavailable}</span> : <ChevronRight size={18} aria-hidden="true" />}
            </button>
          </li>
        })}
      </ul>
    </Resource>}
    {credentials && <StudentLoginDialog reset title="Password reset successfully" credentials={credentials}
      onClose={() => { setCredentials(null); setSelected(null); setInput(''); setQuery('') }} />}
  </section>
}
