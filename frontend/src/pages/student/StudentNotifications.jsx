import { useEffect, useState } from 'react'
import { Bell, BookOpen, CalendarDays, ChevronRight, ClipboardPenLine, GraduationCap, MessageCircle, MessageSquareText, Trophy } from 'lucide-react'
import { Action, Pagination, Panel, Resource } from '../../components/admin/ui.jsx'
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
      className={`grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-xl px-2.5 py-3 text-left transition-colors hover:bg-background focus-visible:outline-2 focus-visible:outline-primary sm:px-3 ${item.readAt ? '' : 'bg-blue-50'}`}>
      <span className={`grid size-11 place-items-center rounded-full text-white sm:size-12 ${color}`}>
        <Icon size={20} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm leading-snug font-semibold wrap-anywhere">{item.title}</span>
        {item.detail && <span className="mt-0.5 block text-sm leading-snug text-secondary wrap-anywhere">{item.detail}</span>}
        <time dateTime={item.createdAt} title={date.format(new Date(item.createdAt))}
          className={`mt-1 block text-xs ${item.readAt ? 'text-secondary' : 'font-bold text-primary-dark'}`}>
          {notificationTime(item.createdAt, now)}
        </time>
      </span>
      <span className="flex items-center gap-1.5">
        {!item.readAt && <span className="size-2 rounded-full bg-blue-700" role="img" aria-label="Unread" />}
        <span className="grid size-7 place-items-center rounded-full bg-background text-secondary">
          <ChevronRight size={17} aria-hidden="true" />
        </span>
      </span>
    </button>
  </li>
}

export default function StudentNotifications({ onOpen }) {
  const notifications = useStudentNotifications()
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

  return <section aria-labelledby="student-notifications-title" className="space-y-3 pt-2">
    <BrowserPushControls />
    {notifications.unread > 0 && <div className="flex justify-end">
      <Action quiet disabled={marking} onClick={markAll}>{marking ? 'Marking as read…' : 'Mark all as read'}</Action>
    </div>}
    <Resource resource={notifications}>
      {notifications.data?.items.length ? <div className="divide-y divide-border rounded-2xl border border-border bg-white shadow-sm">
        {Object.entries(groups).filter(([, items]) => items.length).map(([label, items]) => <section key={label}
          aria-label={label} className="px-1.5 py-2.5 sm:px-2">
          <h2 className="px-2.5 pb-1 text-base font-bold sm:px-3">{label}</h2>
          <ul className="space-y-0.5">
            {items.map((item) => <NotificationRow key={item._id} item={item} now={now} onClick={() => {
              if (!item.readAt) void notifications.markRead(item._id)
              onOpen(item.view)
            }} />)}
          </ul>
        </section>)}
      </div> : <Panel className="grid justify-items-center gap-3 py-8 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-blue-100 text-blue-800"><Bell size={22} aria-hidden="true" /></span>
        <p className="text-sm text-secondary">No notifications yet.</p>
      </Panel>}
      <Pagination list={notifications} />
    </Resource>
  </section>
}
