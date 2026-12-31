import { useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import toast from 'react-hot-toast'
import { Field } from '../../components/admin/fields.jsx'
import { Action, PageHeader, Panel, Rows, Status } from '../../components/admin/ui.jsx'
import { request, signOut } from '../../services/api.js'
import { updateAdminProfile } from '../../store/auth.js'

function EditProfile({ user, onDone }) {
  const dispatch = useDispatch()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const fields = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const updated = await request('/super-admin/profile', {
        method: 'patch',
        data: { name: fields.get('name'), email: fields.get('email'), mobile: fields.get('mobile') },
      })
      dispatch(updateAdminProfile(updated))
      toast.success('Profile updated.')
      onDone()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <form className="space-y-3" onSubmit={submit}>
    <Field label="Name" name="name" defaultValue={user.name} maxLength={120} required disabled={busy} />
    <Field label="Email" name="email" type="email" defaultValue={user.email ?? ''} maxLength={254} disabled={busy} />
    <Field label="Mobile" name="mobile" type="tel" defaultValue={user.mobile ?? ''} maxLength={20} disabled={busy} />
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Action type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Action>
      <Action quiet disabled={busy} onClick={onDone}>Cancel</Action>
    </div>
  </form>
}

export default function Profile() {
  const user = useSelector((state) => state.auth.user)
  const [editing, setEditing] = useState(false)
  return (
    <>
      <PageHeader title={editing ? 'Edit profile' : 'Profile'} />
      <Panel>
        {editing ? <EditProfile user={user} onDone={() => setEditing(false)} /> : <>
          <Rows values={[
            ['Name', user.name], ['Username', user.username], ['Email', user.email],
            ['Mobile', user.mobile], ['Role', 'Super Admin'], ['Status', <Status value={user.status} />],
            ['Last login', user.lastLogin && new Date(user.lastLogin).toLocaleString()],
          ]} />
          <div className="mt-5 flex flex-wrap gap-2">
            <Action onClick={() => setEditing(true)}>Edit profile</Action>
            <Action to="/change-password" quiet>Change password</Action>
            <Action quiet onClick={() => signOut().catch((error) => toast.error(error.message))}>Logout</Action>
          </div>
        </>}
      </Panel>
    </>
  )
}
