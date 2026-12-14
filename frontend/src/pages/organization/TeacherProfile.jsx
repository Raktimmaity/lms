import { CircleUserRound, LockKeyhole, LogOut } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Rows } from '../../components/admin/ui.jsx'
import { signOut } from '../../services/api.js'

export default function TeacherProfile({ name, initials, organization, email }) {
  const logoutDialog = useRef(null)
  const [loggingOut, setLoggingOut] = useState(false)

  async function confirmLogout() {
    setLoggingOut(true)
    try {
      await signOut()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setLoggingOut(false)
    }
  }

  return <section aria-labelledby="teacher-profile-title" className="space-y-3 pt-2">
    <div className="org-profile-hero relative isolate flex min-h-36 items-center gap-4 overflow-hidden rounded-[1.4rem] p-5 text-white">
      <CircleUserRound aria-hidden="true" className="pointer-events-none absolute -right-4 -bottom-12 -z-10 size-44 text-white/15" strokeWidth={1.2} />
      <div aria-hidden="true" className="grid size-16 shrink-0 place-items-center rounded-full bg-white/20 text-2xl font-bold">
        {initials || <CircleUserRound size={30} />}
      </div>
      <div className="min-w-0">
        <h2 className="text-2xl leading-tight font-bold wrap-anywhere">{name}</h2>
        {organization && <p className="mt-1 text-sm text-white/90 wrap-anywhere">{organization.name}</p>}
      </div>
    </div>
    {(organization || email) && <div className="org-class-list p-4">
      <Rows values={[
        ...(organization ? [['Primary subject', organization.primarySubject || 'English']] : []),
        ...(email ? [['Email', email]] : []),
      ]} />
    </div>}
    <Link to="/change-password" className="org-class-list flex min-h-13 items-center gap-3 px-4 text-sm font-semibold text-primary-dark">
      <LockKeyhole size={19} aria-hidden="true" /> Change password
    </Link>
    <button type="button" aria-haspopup="dialog" onClick={() => logoutDialog.current.showModal()}
      className="org-class-list flex min-h-13 w-full items-center justify-center gap-2 px-4 text-sm font-bold text-red-700">
      <LogOut size={19} aria-hidden="true" /> Log out
    </button>
    <dialog ref={logoutDialog} aria-labelledby="teacher-logout-title" aria-describedby="teacher-logout-description"
      onCancel={(event) => { if (loggingOut) event.preventDefault() }}
      className="org-profile-dialog fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl bg-surface p-5 text-heading shadow-xl">
      <h2 id="teacher-logout-title" className="text-lg font-bold">Log out?</h2>
      <p id="teacher-logout-description" className="mt-1 text-sm text-secondary">You’ll need to sign in again to access your teacher dashboard.</p>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" autoFocus disabled={loggingOut} onClick={() => logoutDialog.current.close()}
          className="min-h-11 rounded-xl bg-primary-light px-3 text-sm font-semibold text-primary-dark disabled:opacity-60">Cancel</button>
        <button type="button" disabled={loggingOut} onClick={confirmLogout}
          className="min-h-11 rounded-xl bg-red-700 px-3 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-60">
          {loggingOut ? 'Logging out…' : 'Log out'}
        </button>
      </div>
    </dialog>
  </section>
}
