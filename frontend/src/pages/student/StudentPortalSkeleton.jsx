import { Bell, BookA, BookOpen, BookOpenText, CalendarDays, CircleUserRound, ClipboardPenLine, Ellipsis, House, Moon, Sun } from 'lucide-react'
import PortalNavButton from '../../components/common/PortalNavButton.jsx'
import './studentPortal.css'

const studentTabs = [
  ['home', 'Home', House],
  ['classes', 'Classes', CalendarDays],
  ['dictionary', 'Dictionary', BookA],
  ['homework', 'Homework', ClipboardPenLine],
  ['learn', 'Learn', BookOpenText],
  ['more', 'More', Ellipsis],
]

export function StudentNavigation({ activeView, showLearn, onNavigate }) {
  const tabs = studentTabs.filter(([id]) => id !== 'learn' || showLearn)
  const activeTab = tabs.findIndex(([id]) => id === activeView)
  const activeOnRight = activeTab > 2
  return <nav className="student-bottom portal-nav-slider" aria-label="Student navigation" data-active-side={activeOnRight ? 'right' : 'left'}
    style={{ '--student-right-tabs': tabs.length - 3, '--student-side-index': activeOnRight ? activeTab - 3 : Math.max(0, activeTab) }}>
    {tabs.map(([id, label, Icon]) => id === 'dictionary' ? (
      <button key={id} type="button" className="student-nav-dictionary"
        aria-current={activeView === id ? 'page' : undefined} disabled={!onNavigate}
        onClick={onNavigate && (() => onNavigate(id))}>
        <span className="student-nav-dictionary-icon"><Icon size={30} aria-hidden="true" /></span>
        <span>{label}</span>
      </button>
    ) : <PortalNavButton key={id} icon={Icon} label={label} active={activeView === id}
      disabled={!onNavigate} onClick={onNavigate && (() => onNavigate(id))} />)}
  </nav>
}

export function StudentNameSkeleton() {
  return <span aria-hidden="true" className="block h-4 w-28 max-w-full rounded bg-slate-200 motion-safe:animate-pulse" />
}

export function WordOfDaySkeleton() {
  return <section aria-label="Word of the Day" aria-busy="true"
    className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
    <div className="p-4">
      <div aria-hidden="true" className="space-y-2 motion-safe:animate-pulse">
        <div className="h-4 w-28 rounded bg-slate-200" />
        <div className="flex items-center justify-between">
          <div className="h-8 w-32 rounded bg-slate-200" />
          <div className="size-11 rounded-xl bg-slate-200" />
        </div>
        <div className="h-3 w-3/4 rounded bg-slate-200" />
      </div>
    </div>
    <div aria-hidden="true" className="grid grid-cols-2 gap-2.5 border-t border-slate-100 p-4 motion-safe:animate-pulse">
      <div className="h-14 rounded-xl bg-slate-100" />
      <div className="h-14 rounded-xl bg-slate-100" />
      <div className="h-6 w-3/4 rounded-full bg-slate-100" />
      <div className="h-6 w-3/4 rounded-full bg-slate-100" />
    </div>
  </section>
}

export function StudentDashboardSkeleton() {
  return <div role="status" className="space-y-4 py-2">
    <span className="sr-only">Loading student dashboard</span>
    <div aria-hidden="true" className="space-y-4 motion-safe:animate-pulse">
      <div className="student-greeting" data-overlap-upcoming="true">
        <div className="space-y-2">
          <div className="h-5 w-28 rounded bg-slate-200" />
          <div className="h-8 w-36 rounded bg-slate-200" />
        </div>
        <div className="student-greeting-art rounded-2xl bg-slate-200" />
      </div>
      <div className="relative h-32 rounded-2xl bg-slate-200" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-20 rounded-2xl bg-slate-200" />
        <div className="h-20 rounded-2xl bg-slate-200" />
      </div>
    </div>
    <WordOfDaySkeleton />
  </div>
}

export default function StudentPortalSkeleton({ darkMode }) {
  const ThemeIcon = darkMode ? Sun : Moon
  return <div className="student-shell student-home">
    <header className="student-top" aria-hidden="true">
      <div className="student-brand">
        <BookOpen size={29} fill="#43c0bf" color="#077978" />
        <StudentNameSkeleton />
      </div>
      <ThemeIcon size={21} fill="currentColor" className={`mx-auto ${darkMode ? 'student-theme-sun' : 'student-theme-moon'}`} />
      <Bell size={22} className="mx-auto" />
      <span className="student-profile-icon mx-auto"><CircleUserRound size={21} /></span>
    </header>
    <main className="student-main"><StudentDashboardSkeleton /></main>
    <StudentNavigation />
  </div>
}
