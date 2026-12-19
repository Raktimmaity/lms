import { Bell } from 'lucide-react'
import { Panel } from '../admin/ui.jsx'

export default function EmptyNotifications() {
  return <Panel className="grid justify-items-center gap-3 py-8 text-center">
    <span className="grid size-12 place-items-center rounded-full bg-blue-100 text-blue-800"><Bell size={22} aria-hidden="true" /></span>
    <p className="text-sm text-secondary">No notifications yet.</p>
  </Panel>
}
