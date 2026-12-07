import {
  ArrowLeft, ArrowRight, Bell, BookOpen, CalendarDays, ChevronDown, ClipboardPenLine,
  Grid2X2, House, Layers3, LogOut, Menu, Plus, ReceiptText, Settings, Star, UsersRound, WalletCards, X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Field } from '../../components/admin/fields.jsx'
import { Action, Pagination, Resource, Rows, Status } from '../../components/admin/ui.jsx'
import { pretty, recordsFor } from '../../components/admin/options.js'
import { useResource } from '../../hooks/useResource.js'
import { request, signOut } from '../../services/api.js'
import BatchForm from '../super-admin/batches/BatchForm.jsx'
import Students, { AddStudent } from './Students.jsx'
import LearningContent from './LearningContent.jsx'
import './organizationDashboard.css'

const metrics = [
  { label: 'Total Students', icon: UsersRound, tone: 'blue', key: 'totalStudents' },
  { label: 'Active Batches', icon: Layers3, tone: 'purple', key: 'activeBatches' },
  { label: 'Upcoming Classes', icon: CalendarDays, tone: 'cyan', key: 'upcomingCount' },
  { label: 'Homework to Check', icon: ClipboardPenLine, tone: 'orange' },
  { label: 'Monthly Collection', icon: WalletCards, tone: 'green', key: 'monthlyCollection', money: true },
  { label: 'Pending Fees', icon: ReceiptText, tone: 'pink', key: 'pendingFees', money: true },
]
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })

function formatSlot(slot) {
  const [hour, minute] = slot.startTime.split(':').map(Number)
  return `${pretty(slot.weekday).slice(0, 3)}, ${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`
}

function BookStack() {
  return <div className="org-book-stack" aria-hidden="true">
    <span className="org-pencil org-pencil-one" /><span className="org-pencil org-pencil-two" /><span className="org-pencil org-pencil-three" />
    <span className="org-stack-book org-stack-bottom" />
    <span className="org-stack-book org-stack-middle"><span>English</span></span>
    <span className="org-stack-book org-stack-top" />
  </div>
}

function OpenBook() {
  return <div className="org-open-book" aria-hidden="true">
    <span className="org-open-cover" /><span className="org-page org-page-left" /><span className="org-page org-page-right" />
    <Star className="org-book-star org-book-star-big" /><Star className="org-book-star org-book-star-small" />
  </div>
}

function Stats({ data, onStudents }) {
  return <dl className="grid grid-cols-2 gap-x-2.5 gap-y-2">
    {metrics.map(({ label, icon: Icon, tone, key, money }) => (
      <div key={label} className={`org-stat relative org-tone-${tone}`}>
        <span className="org-stat-icon"><Icon aria-hidden="true" size={25} strokeWidth={2.35} /></span>
        <div className="min-w-0">
          <dt className="text-[.69rem] leading-tight font-semibold min-[390px]:text-xs">
            {key === 'pendingFees' ? <button type="button" onClick={onStudents} className="text-left after:absolute after:inset-0 hover:underline">{label}</button> : label}
          </dt>
          <dd className={money ? 'org-stat-value org-stat-money' : 'org-stat-value'}>
            {key ? (money && Number.isFinite(data?.[key]) ? rupees.format(data[key]) : data?.[key] ?? '—') : <><span aria-hidden="true">—</span><span className="sr-only">Not available</span></>}
          </dd>
        </div>
      </div>
    ))}
  </dl>
}

function SpecialClass({ slot }) {
  return <section className="org-banner org-special">
    <div className="relative z-10">
      <p className="mb-1 flex items-center gap-2 text-xs font-semibold sm:text-sm"><Star size={17} fill="#ffdc72" stroke="#ffdc72" aria-hidden="true" /> Upcoming Special Class</p>
      <h2 className="text-[1.2rem] leading-tight font-bold tracking-tight min-[390px]:text-[1.4rem]">{slot.name}</h2>
      <p className="mt-2 flex items-center gap-2 text-xs sm:text-sm"><CalendarDays size={16} aria-hidden="true" />{formatSlot(slot)}</p>
    </div>
    <OpenBook />
  </section>
}

function UpcomingClasses({ slots, onClasses }) {
  return <section aria-labelledby="upcoming-title">
    <div className="mb-1 flex items-center justify-between gap-2 px-0.5">
      <h2 id="upcoming-title" className="text-lg font-bold tracking-tight min-[390px]:text-xl">Upcoming Classes</h2>
      <button type="button" onClick={onClasses} className="flex min-h-11 shrink-0 items-center gap-1 px-1 text-xs font-semibold text-indigo-800">
        View All <ArrowRight size={14} aria-hidden="true" />
      </button>
    </div>
    <div className="org-class-list">
      {slots.length ? <ul>
        {slots.map((slot, index) => {
          const special = slot.type === 'GRAMMAR_SPECIAL'
          const Icon = special ? Star : BookOpen
          return <li key={`${slot.batchId}-${slot.weekday}-${slot.startTime}`} className="org-class-row">
            <span className={`org-class-icon org-tone-${special ? 'orange' : index === 0 ? 'purple' : 'blue'}`}><Icon size={22} aria-hidden="true" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm leading-tight font-bold wrap-anywhere">{slot.name}</p>
              <p className="mt-0.5 text-[.7rem] text-indigo-950/75">{slot.className || pretty(slot.type)}</p>
            </div>
            <time className="max-w-24 shrink-0 text-right text-[.7rem] font-medium min-[390px]:text-xs">{formatSlot(slot)}</time>
          </li>
        })}
      </ul> : <p className="px-3 py-4 text-sm text-secondary">No upcoming classes scheduled.</p>}
    </div>
  </section>
}

function BatchList({ dashboard, page, setPage, updateStatus, saving, onHome, onCreate, showFees }) {
  const [expanded, setExpanded] = useState(null)
  const batches = dashboard.data?.batches
  return <section aria-labelledby="organization-batches">
    <button type="button" onClick={onHome} className="flex min-h-11 items-center gap-2 px-1 text-sm font-semibold text-primary-dark">
      <ArrowLeft size={16} aria-hidden="true" /> Home
    </button>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
      <h1 id="organization-batches" className="text-xl font-bold">Classes & batches</h1>
      <Action onClick={onCreate}><Plus size={17} aria-hidden="true" /> Create class</Action>
    </div>
    <Resource resource={dashboard} empty={batches?.items.length === 0}>
      <div className="space-y-2">
        {batches?.items.map((batch) => (
          <details key={batch._id} open={expanded === batch._id} className="org-class-list">
            <summary className="org-class-row cursor-pointer list-none" onClick={(event) => {
              event.preventDefault()
              setExpanded((current) => current === batch._id ? null : batch._id)
            }}>
              <span className="org-class-icon org-tone-purple"><Layers3 size={20} aria-hidden="true" /></span>
              <span className="min-w-0 flex-1 text-sm font-bold wrap-anywhere">{batch.name}</span>
              <Status value={batch.status} /><ChevronDown size={16} aria-hidden="true" />
            </summary>
            <div className="border-t border-violet-100 px-4 pb-3">
              {showFees && <p className="pt-3 text-sm font-semibold">{rupees.format(batch.monthlyFee ?? 0)} per student / month</p>}
              <ul className="space-y-1 py-3 text-sm">
                {batch.schedule.map((slot, index) => <li key={index}>{formatSlot(slot)} - {slot.endTime}</li>)}
              </ul>
              <Action quiet disabled={Boolean(saving)} onClick={() => updateStatus(batch)}>
                {batch.status === 'ACTIVE' ? 'Deactivate batch' : 'Activate batch'}
              </Action>
            </div>
          </details>
        ))}
      </div>
    </Resource>
    <Pagination list={{ data: batches, page, setPage }} />
  </section>
}

function Workspace({ organization, view, onView }) {
  const [page, setPage] = useState(1)
  const [studentPage, setStudentPage] = useState(1)
  const [saving, setSaving] = useState(null)
  const path = `/organization/workspaces/${organization._id}`
  const dashboard = useResource(`${path}/dashboard?page=${page}`)

  async function updateStatus(batch) {
    setSaving(batch._id)
    try {
      const status = batch.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
      await request(`${path}/batches/${batch._id}/status`, { method: 'patch', data: { status } })
      toast.success('Batch status updated.')
      dashboard.retry()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSaving(null)
    }
  }

  if (view === 'create') {
    return <BatchForm workspace={organization} onCancel={() => onView('classes')} onSaved={() => {
      setPage(1)
      dashboard.retry()
      onView('classes')
    }} />
  }

  if (view === 'add-student') {
    return <AddStudent path={path} onCancel={() => onView('students')} onClasses={() => onView('classes')} onSaved={() => {
      setStudentPage(1)
      dashboard.retry()
      onView('students')
    }} />
  }

  if (view === 'learning') return <LearningContent path={path} />

  if (view === 'students') {
    return <Students path={path} page={studentPage} setPage={setStudentPage} onAdd={() => onView('add-student')} onChange={dashboard.retry} />
  }

  if (view === 'classes') {
    return <BatchList dashboard={dashboard} page={page} setPage={setPage} updateStatus={updateStatus} saving={saving}
      onHome={() => onView('home')} onCreate={() => onView('create')} showFees={organization.type !== 'SCHOOL'} />
  }

  return <div className="space-y-3.5">
    <section className="org-banner org-welcome">
      <div className="relative z-10">
        <h1 className="text-[1.22rem] leading-[1.14] font-bold tracking-tight wrap-anywhere min-[390px]:text-[1.46rem]">
          Welcome back,<br />{organization.name}!
        </h1>
        <p className="mt-1.5 text-[.7rem] text-white/95 min-[390px]:text-xs">Manage your English tuition.</p>
      </div>
      <BookStack />
    </section>
    <Resource resource={dashboard}>
      <Stats data={dashboard.data} onStudents={() => onView('students')} />
      {dashboard.data?.upcomingSpecial && <SpecialClass slot={dashboard.data.upcomingSpecial} />}
      <UpcomingClasses slots={dashboard.data?.upcomingClasses ?? []} onClasses={() => onView('classes')} />
    </Resource>
  </div>
}

function DashboardSheet({ panel, onClose, organization, onCreate, onAddStudent, onLearning, onDetails }) {
  const dialog = useRef(null)
  useEffect(() => {
    const element = dialog.current
    if (!element.open) element.showModal()
  }, [])

  const title = { more: 'More', actions: 'Quick actions', alerts: 'Notifications', details: 'Organization details' }[panel]
  return <dialog ref={dialog} onClose={onClose} aria-labelledby="org-sheet-title" className="org-sheet">
    <header className="mb-3 flex items-center justify-between gap-2">
      <h2 id="org-sheet-title" className="text-lg font-bold">{title}</h2>
      <form method="dialog"><button type="submit" className="org-icon-button" aria-label="Close"><X size={20} /></button></form>
    </header>
    {panel === 'alerts' && <p className="pb-2 text-sm text-secondary">No notifications to display.</p>}
    {panel === 'details' && <Rows values={[
      ['Organization', organization?.name], ['Organization code', organization?.organizationCode],
      ['Type', pretty(organization?.type)], ['Mobile', organization?.mobile], ['Email', organization?.email],
    ]} />}
    {panel === 'actions' && <div className="grid gap-2">
      {organization && <Action onClick={onCreate}><Plus size={17} aria-hidden="true" /> Create class</Action>}
      {organization && <Action quiet onClick={onAddStudent}><UsersRound size={17} className="mr-2" aria-hidden="true" /> Add student</Action>}
      <Action quiet onClick={onDetails}>View organization details</Action>
    </div>}
    {panel === 'more' && <div className="grid gap-1">
      {organization && <button type="button" onClick={onLearning} className="org-menu-action"><BookOpen size={18} aria-hidden="true" /> Learning content</button>}
      <Link to="/change-password" className="org-menu-action"><Settings size={18} aria-hidden="true" /> Change password</Link>
      <button type="button" className="org-menu-action" onClick={() => signOut().catch((error) => toast.error(error.message))}>
        <LogOut size={18} aria-hidden="true" /> Log out
      </button>
    </div>}
  </dialog>
}

function BottomNavigation({ view, onView, onPanel }) {
  return <nav className="org-bottom-nav" aria-label="Organization navigation">
    <button type="button" aria-current={view === 'home' ? 'page' : undefined} onClick={() => onView('home')}>
      <House size={24} fill={view === 'home' ? 'currentColor' : 'none'} aria-hidden="true" />Home
    </button>
    <button type="button" aria-current={view === 'classes' || view === 'create' ? 'page' : undefined} onClick={() => onView('classes')}>
      <CalendarDays size={24} aria-hidden="true" />Classes
    </button>
    <button type="button" className="org-nav-add" aria-label="Quick actions" onClick={() => onPanel('actions')}>
      <Plus size={28} aria-hidden="true" />
    </button>
    <button type="button" aria-current={view === 'students' || view === 'add-student' ? 'page' : undefined} onClick={() => onView('students')}>
      <UsersRound size={24} aria-hidden="true" />Students
    </button>
    <button type="button" onClick={() => onPanel('more')}>
      <Grid2X2 size={23} aria-hidden="true" />More
    </button>
  </nav>
}

export default function OrganizationDashboard() {
  const workspaces = useResource('/organization/workspaces')
  const [selected, setSelected] = useState('')
  const [view, setView] = useState('home')
  const [panel, setPanel] = useState(null)
  const organization = workspaces.data?.find(({ _id }) => _id === selected) ?? workspaces.data?.[0]

  function showView(next) {
    setView(next)
    window.scrollTo(0, 0)
  }

  return <div className="org-app">
    <header className="org-top-bar">
      <button type="button" onClick={() => setPanel('more')} aria-label="Open menu" className="org-icon-button"><Menu size={23} aria-hidden="true" /></button>
      <button type="button" onClick={() => setPanel('details')} className="flex min-h-11 min-w-0 items-center justify-center gap-2 px-1 text-left" aria-label="View organization details">
        <BookOpen size={29} strokeWidth={1.65} fill="#9b66e8" className="shrink-0 text-violet-800" aria-hidden="true" />
        <span className="min-w-0"><span className="block text-base leading-tight font-bold tracking-tight min-[390px]:text-lg">English Tuition</span>
          <span className="block text-[.67rem] leading-tight text-primary-dark min-[390px]:text-xs">Organization Portal</span></span>
      </button>
      <button type="button" onClick={() => setPanel('alerts')} aria-label="Notifications" className="org-icon-button"><Bell size={23} aria-hidden="true" /></button>
    </header>
    <main className="org-main">
      <Resource resource={workspaces}>
        {workspaces.data?.length > 1 && <div className="mb-3">
          <Field id="workspace" label="Organization" options={recordsFor(workspaces.data)} value={organization._id}
            onChange={(event) => { setSelected(event.target.value); showView('home') }} />
        </div>}
        {organization ? <Workspace key={organization._id} organization={organization} view={view} onView={showView} /> :
          <section className="org-class-list p-4"><h1 className="text-lg font-bold">Organization dashboard</h1>
            <p className="mt-2 text-sm text-secondary">No active organization is assigned to this account.</p></section>}
      </Resource>
    </main>
    <BottomNavigation view={view} onView={showView} onPanel={setPanel} />
    {panel && <DashboardSheet key={panel} panel={panel} onClose={() => setPanel(null)} organization={organization} onDetails={() => setPanel('details')}
      onCreate={() => { setPanel(null); showView('create') }}
      onAddStudent={() => { setPanel(null); showView('add-student') }}
      onLearning={() => { setPanel(null); showView('learning') }} />}
  </div>
}
