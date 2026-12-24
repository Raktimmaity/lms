import { useEffect, useState } from 'react'
import { Bell, BookOpen, CalendarDays, ChevronRight, ClipboardPenLine, GraduationCap, IndianRupee, MessageCircle, MessageSquareText, Trophy } from 'lucide-react'
import { Action, Pagination, Resource } from '../../components/admin/ui.jsx'
import EmptyNotifications from '../../components/common/EmptyNotifications.jsx'
import BrowserPushControls from './BrowserPushControls.jsx'
import { useStudentNotifications } from './StudentNotificationContext.js'

const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
const shortDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium' })
const relative = new Intl.RelativeTimeFormat('en-IN', { numeric: 'always', style: 'short' })

const activityStyles = {
  home: [CalendarDays, 'bg-indigo-700'],
  classes: [CalendarDays, 'bg-blue-700'],
  homework: [ClipboardPenLine, 'bg-violet-700'],
  learn: [BookOpen, 'bg-teal-700'],
  fees: [IndianRupee, 'bg-emerald-700'],
  'pending-fees': [IndianRupee, 'bg-emerald-700'],
  'student-doubts': [MessageCircle, 'bg-violet-700'],
  'ask-doubt': [MessageCircle, 'bg-violet-700'],
  'study-feedback': [MessageSquareText, 'bg-emerald-700'],
  scores: [Trophy, 'bg-amber-700'],
  syllabus: [GraduationCap, 'bg-blue-700'],
  submissions: [ClipboardPenLine, 'bg-violet-700'],
}

function notificationTime(createdAt, now) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(createdAt)) / 60_000))
  if (!minutes) return 'Just now'
  if (minutes < 60) return relative.format(-minutes, 'minute')
  if (minutes < 1440) return relative.format(-Math.floor(minutes / 60), 'hour')
  if (minutes < 10080) return relative.format(-Math.floor(minutes / 1440), 'day')
  return shortDate.format(new Date(createdAt))
}

function NotificationRow({ item, now, onClick }) {
  const [Icon, color] = activityStyles[item.view] ?? [Bell, 'bg-blue-700']
  return <li>
    <button type="button" onClick={onClick}
      className={`grid min-h-12 w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 px-2.5 py-2 text-left transition-colors hover:bg-primary-light/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${item.readAt ? '' : 'bg-primary-light/35'}`}>
      <span className={`grid size-8 place-items-center rounded-lg text-white ${color}`}>
        <Icon size={16} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm leading-snug font-semibold wrap-anywhere">{item.title}</span>
        {item.detail && <span className="block text-xs leading-snug text-secondary wrap-anywhere">{item.detail}</span>}
        <time dateTime={item.createdAt} title={date.format(new Date(item.createdAt))}
          className={`mt-0.5 block text-xs ${item.readAt ? 'text-secondary' : 'font-medium text-primary-dark'}`}>
          {notificationTime(item.createdAt, now)}
        </time>
      </span>
      <span className="flex items-center gap-1.5">
        {!item.readAt && <span className="size-2 rounded-full bg-blue-700" role="img" aria-label="Unread" />}
        <ChevronRight size={15} className="text-secondary" aria-hidden="true" />
      </span>
    </button>
  </li>
}

export function NotificationInbox({ notifications, onOpen, pushEndpoint, heading = 'student-notifications-title' }) {
  const [marking, setMarking] = useState(false)
  const [now, setNow] = useState(Date.now)
  const today = new Date(now).toDateString()
  const groups = { Today: [], Earlier: [] }
  for (const item of notifications.data?.items ?? []) {
    groups[new Date(item.createdAt).toDateString() === today ? 'Today' : 'Earlier'].push(item)
  }

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])

  async function markAll() {
    setMarking(true)
    await notifications.markRead()
    setMarking(false)
  }

  return <section aria-labelledby={heading} className="mx-auto w-full max-w-lg space-y-2.5 pt-2">
    <BrowserPushControls key={pushEndpoint} endpoint={pushEndpoint} />
    {notifications.unread > 0 && <div className="flex justify-end">
      <Action quiet className="min-h-10 rounded-lg px-2 text-xs font-semibold text-primary-dark hover:bg-primary-light disabled:opacity-50"
        disabled={marking} onClick={markAll}>{marking ? 'Marking as read…' : 'Mark all as read'}</Action>
    </div>}
    <Resource resource={notifications}>
      {notifications.data?.items.length ? <div className="space-y-3">
        {Object.entries(groups).filter(([, items]) => items.length).map(([label, items]) => <section key={label}
          aria-label={label}>
          <h2 className="mb-1 px-1 text-xs font-semibold text-secondary">{label}</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
            {items.map((item) => <NotificationRow key={item._id} item={item} now={now} onClick={() => {
              if (!item.readAt) void notifications.markRead(item._id)
              onOpen(item.view, item)
            }} />)}
          </ul>
        </section>)}
      </div> : <EmptyNotifications />}
      <Pagination list={notifications} />
    </Resource>
  </section>
}

export default function StudentNotifications({ onOpen }) {
  const notifications = useStudentNotifications()
  return <NotificationInbox notifications={notifications} onOpen={onOpen} />
}
