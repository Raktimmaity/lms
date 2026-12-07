import { useSelector } from 'react-redux'
import toast from 'react-hot-toast'
import { Action, PageHeader, Panel, Rows, Status } from '../../components/admin/ui.jsx'
import { signOut } from '../../services/api.js'

export default function Profile() {
  const user = useSelector((state) => state.auth.user)
  return (
    <>
      <PageHeader title="Profile" />
      <Panel>
        <Rows values={[
          ['Name', user.name], ['Username', user.username], ['Email', user.email],
          ['Mobile', user.mobile], ['Role', 'Super Admin'], ['Status', <Status value={user.status} />],
          ['Last login', user.lastLogin && new Date(user.lastLogin).toLocaleString()],
        ]} />
        <div className="mt-5 flex flex-wrap gap-2">
          <Action to="/change-password" quiet>Change password</Action>
          <Action quiet onClick={() => signOut().catch((error) => toast.error(error.message))}>Logout</Action>
        </div>
      </Panel>
    </>
  )
}
