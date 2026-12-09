import { Bell, BookOpen, BookOpenText, CalendarDays, CircleUserRound, ClipboardPenLine, Ellipsis, House, Leaf } from 'lucide-react'
import PortalNavButton from '../../components/common/PortalNavButton.jsx'
import './studentPortal.css'

const studentTabs = [
  ['home', 'Home', House],
  ['learn', 'Learn', BookOpenText],
  ['classes', 'Classes', CalendarDays],
  ['homework', 'Homework', ClipboardPenLine],
  ['more', 'More', Ellipsis],
]

export function StudentNavigation({ activeView, showLearn, onNavigate }) {
  const tabs = studentTabs.filter(([id]) => id !== 'learn' || showLearn)
  const activeTab = tabs.findIndex(([id]) => id === activeView)
  return <nav className="student-bottom portal-nav-slider" aria-label="Student navigation"
    style={{ '--portal-tab-count': tabs.length, '--portal-active-tab': Math.max(0, activeTab) }}>
    {tabs.map(([id, label, Icon]) => (
      <PortalNavButton key={id} icon={Icon} label={label} active={activeView === id}
        disabled={!onNavigate} onClick={onNavigate && (() => onNavigate(id))} />
    ))}
  </nav>
}

export function StudentNameSkeleton() {
  return <span aria-hidden="true" className="mb-1 block h-4 w-28 rounded bg-slate-200 motion-safe:animate-pulse" />
}

export function WordOfDaySkeleton() {
  return <section aria-label="Word of the Day" aria-busy="true"
    className="overflow-hidden rounded-2xl border border-teal-200 bg-white shadow-sm">
    <div className="space-y-1.5 bg-linear-to-br from-emerald-50 via-teal-50 to-teal-100 p-3">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-emerald-950">
        <Leaf size={17} className="text-emerald-700" aria-hidden="true" /> Word of the Day
      </h2>
      <div aria-hidden="true" className="space-y-2 motion-safe:animate-pulse">
        <div className="flex items-center justify-between">
          <div className="h-6 w-32 rounded bg-teal-200" />
          <div className="size-11 rounded-full bg-teal-200" />
        </div>
        <div className="h-3 w-3/4 rounded bg-teal-200" />
      </div>
    </div>
    <div aria-hidden="true" className="grid grid-cols-2 gap-2 p-3 motion-safe:animate-pulse">
      <div className="h-12 rounded-lg bg-slate-100" />
      <div className="h-12 rounded-lg bg-slate-100" />
      <div className="h-6 w-3/4 rounded-full bg-slate-100" />
      <div className="h-6 w-3/4 rounded-full bg-slate-100" />
    </div>
  </section>
}

export function StudentDashboardSkeleton() {
  return <div role="status" className="space-y-4 py-2">
    <span className="sr-only">Loading student dashboard</span>
    <div aria-hidden="true" className="space-y-4 motion-safe:animate-pulse">
      <div className="flex h-20 items-center justify-between px-1">
        <div className="space-y-2">
          <div className="h-5 w-28 rounded bg-slate-200" />
          <div className="h-8 w-36 rounded bg-slate-200" />
        </div>
        <div className="size-16 rounded-2xl bg-slate-200" />
      </div>
      <div className="h-32 rounded-2xl bg-slate-200" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-20 rounded-2xl bg-slate-200" />
        <div className="h-20 rounded-2xl bg-slate-200" />
      </div>
    </div>
    <WordOfDaySkeleton />
  </div>
}

export default function StudentPortalSkeleton() {
  return <div className="student-shell student-home">
    <header className="student-top" aria-hidden="true">
      <div className="student-brand">
        <BookOpen size={29} fill="#43c0bf" color="#077978" />
        <span><StudentNameSkeleton /><small>Student Portal</small></span>
      </div>
      <Bell size={22} className="mx-auto" />
      <span className="student-profile-icon mx-auto"><CircleUserRound size={21} /></span>
    </header>
    <main className="student-main"><StudentDashboardSkeleton /></main>
    <StudentNavigation />
  </div>
}
