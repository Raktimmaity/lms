import { Bell } from 'lucide-react'

export default function EmptyNotifications() {
  return <div className="flex items-center gap-2.5 rounded-xl border border-border bg-surface p-2.5">
    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-light text-primary-dark"><Bell size={16} aria-hidden="true" /></span>
    <p className="text-sm text-secondary">No notifications yet.</p>
  </div>
}
