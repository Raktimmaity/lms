import {
  ArrowLeft, ArrowRight, Bell, BookOpen, CalendarDays, ChevronDown, ClipboardPenLine,
  Ellipsis, House, Layers3, LogOut, Plus, ReceiptText, Settings, Star, UsersRound, WalletCards, X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Field } from '../../components/admin/fields.jsx'
import { Action, Pagination, Resource, Rows, Status } from '../../components/admin/ui.jsx'
import { LessonDate } from '../../components/common/LessonSummary.jsx'
import PortalNavButton from '../../components/common/PortalNavButton.jsx'
import { classTypeLabel, pretty, recordsFor } from '../../components/admin/options.js'
import { useResource } from '../../hooks/useResource.js'
import { request, signOut } from '../../services/api.js'
import BatchForm from '../super-admin/batches/BatchForm.jsx'
import Students, { AddStudent } from './Students.jsx'
import LearningContent from './LearningContent.jsx'
import Homework from './Homework.jsx'
import ClassTypes from './ClassTypes.jsx'
import SubjectSettings from './SubjectSettings.jsx'
import ClassLessonPlans, { LessonPlansMenu } from './ClassLessonPlans.jsx'
import './organizationDashboard.css'

const metrics = [
  { label: 'Total Students', icon: UsersRound, tone: 'blue', key: 'totalStudents' },
  { label: 'Active Batches', icon: Layers3, tone: 'purple', key: 'activeBatches' },
  { label: 'Upcoming Classes', icon: CalendarDays, tone: 'cyan', key: 'upcomingCount' },
  { label: 'Homework', icon: ClipboardPenLine, tone: 'orange', key: 'totalHomework' },
  { label: 'Monthly Collection', icon: WalletCards, tone: 'green', key: 'monthlyCollection', money: true },
  { label: 'Pending Fees', icon: ReceiptText, tone: 'pink', key: 'pendingFees', money: true },
]
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const quickActionsDelay = 180

function formatSlot(slot) {
  const [hour, minute] = slot.startTime.split(':').map(Number)
  return `${pretty(slot.weekday).slice(0, 3)}, ${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`
}

function BookStack({ subject }) {
  return <div className="org-book-stack" aria-hidden="true">
    <span className="org-pencil org-pencil-one" /><span className="org-pencil org-pencil-two" /><span className="org-pencil org-pencil-three" />
    <span className="org-stack-book org-stack-bottom" />
    <span className="org-stack-book org-stack-middle"><span>{subject}</span></span>
    <span className="org-stack-book org-stack-top" />
  </div>
}

function OpenBook() {
  return <div className="org-open-book" aria-hidden="true">
    <span className="org-open-cover" /><span className="org-page org-page-left" /><span className="org-page org-page-right" />
    <Star className="org-book-star org-book-star-big" /><Star className="org-book-star org-book-star-small" />
  </div>
}

function Stats({ data, onStudents, onHomework }) {
  return <dl className="grid grid-cols-2 gap-x-2.5 gap-y-2">
    {metrics.map(({ label, icon: Icon, tone, key, money }) => (
      <div key={label} className={`org-stat relative org-tone-${tone}`}>
        <span className="org-stat-icon"><Icon aria-hidden="true" size={25} strokeWidth={2.35} /></span>
        <div className="min-w-0">
          <dt className="text-[.69rem] leading-tight font-semibold min-[390px]:text-xs">
            {['pendingFees', 'totalHomework'].includes(key) ? <button type="button" onClick={key === 'pendingFees' ? onStudents : onHomework}
              className="text-left after:absolute after:inset-0 hover:underline">{label}</button> : label}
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
      {slot.lessonPlan && <p className="mt-1 text-xs wrap-anywhere">{slot.lessonPlan.topic}</p>}
      <p className="mt-2 flex flex-wrap items-center gap-x-2 text-xs sm:text-sm"><CalendarDays size={16} aria-hidden="true" /><LessonDate value={slot.date} />{formatSlot(slot)}</p>
    </div>
    <OpenBook />
  </section>
}

function UpcomingClasses({ slots, onClasses, subject }) {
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
              <p className="mt-0.5 text-[.7rem] text-indigo-950/75 wrap-anywhere">{slot.lessonPlan?.title || slot.className || classTypeLabel(slot, subject)}</p>
            </div>
            <span className="max-w-24 shrink-0 text-right text-[.7rem] font-medium min-[390px]:text-xs">
              <span className="block">{formatSlot(slot)}</span><LessonDate value={slot.date} />
            </span>
          </li>
        })}
      </ul> : <p className="px-3 py-4 text-sm text-secondary">No upcoming classes scheduled.</p>}
    </div>
  </section>
}

function BatchList({ dashboard, workspacePath, page, setPage, updateStatus, saving, onCreate, onEdit, onDelete, onClassTypes, showFees, subject }) {
  const [expanded, setExpanded] = useState(null)
  const batches = dashboard.data?.batches
  return <section aria-labelledby="organization-batches">
    <div className="mb-3 flex flex-wrap justify-end gap-2 px-1">
      <Action quiet onClick={onClassTypes}>Class types</Action>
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
              <span className="min-w-0 flex-1 text-sm font-bold wrap-anywhere">
                {batch.name}<span className="block text-xs font-medium text-secondary">{classTypeLabel(batch, subject)}</span>
              </span>
              <Status value={batch.status} /><ChevronDown size={16} aria-hidden="true" />
            </summary>
            <div className="border-t border-violet-100 px-4 pb-3">
              {showFees && <p className="pt-3 text-sm font-semibold">{rupees.format(batch.monthlyFee ?? 0)} per student / month</p>}
              <ul className="space-y-1 py-3 text-sm">
                {batch.schedule.map((slot, index) => <li key={index}>{formatSlot(slot)} - {slot.endTime}</li>)}
              </ul>
              <div className="flex flex-wrap gap-2">
                <Action quiet onClick={() => onEdit(batch)}>Edit class</Action>
                <Action quiet disabled={Boolean(saving)} onClick={() => updateStatus(batch)}>
                  {batch.status === 'ACTIVE' ? 'Deactivate batch' : 'Activate batch'}
                </Action>
                <Action quiet disabled={Boolean(saving)} onClick={() => onDelete(batch)}>Delete class</Action>
              </div>
              {expanded === batch._id && <ClassLessonPlans batch={batch} workspacePath={workspacePath} onChanged={dashboard.retry} />}
            </div>
          </details>
        ))}
      </div>
    </Resource>
    <Pagination list={{ data: batches, page, setPage }} />
  </section>
}

function Workspace({ organization, view, onView, onWorkspaceChanged }) {
  const [page, setPage] = useState(1)
  const [studentPage, setStudentPage] = useState(1)
  const [saving, setSaving] = useState(null)
  const [selectedBatch, setSelectedBatch] = useState(null)
  const path = `/organization/workspaces/${organization._id}`
  const subject = organization.primarySubject || 'English'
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

  async function deleteClass(batch) {
    if (!window.confirm(`Permanently delete “${batch.name}”? Its schedule will be removed and future fees will stop. Past balances, payments, and submissions will be kept.`)) return
    setSaving(batch._id)
    try {
      await request(`${path}/batches/${batch._id}`, { method: 'delete' })
      toast.success('Class permanently deleted.')
      setPage(1)
      dashboard.retry()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSaving(null)
    }
  }

  if (view === 'create' || (view === 'edit-class' && selectedBatch)) {
    const batch = view === 'edit-class' ? selectedBatch : undefined
    return <BatchForm key={batch?._id ?? 'new'} workspace={organization} item={batch} onCancel={() => onView('classes')} onSaved={() => {
      if (!batch) setPage(1)
      setSelectedBatch(null)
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

  if (view === 'lesson-plans') return <LessonPlansMenu path={path} onChanged={dashboard.retry} />
  if (view === 'homework') return <Homework path={path} onChanged={dashboard.retry} />
  if (view === 'class-types') return <ClassTypes workspacePath={path} subject={subject} onCreateClass={() => onView('create')} />
  if (view === 'subject') return <SubjectSettings path={path} subject={subject} onCancel={() => onView('home')} onSaved={() => {
    onWorkspaceChanged()
    onView('home')
  }} />

  if (view === 'students') {
    return <Students path={path} page={studentPage} setPage={setStudentPage} onAdd={() => onView('add-student')} onChange={dashboard.retry} />
  }

  if (view === 'classes') {
    return <BatchList dashboard={dashboard} workspacePath={path} page={page} setPage={setPage} updateStatus={updateStatus} saving={saving}
      onCreate={() => onView('create')} onEdit={(batch) => {
        setSelectedBatch(batch)
        onView('edit-class')
      }} onDelete={deleteClass} onClassTypes={() => onView('class-types')} subject={subject} showFees={organization.type !== 'SCHOOL'} />
  }

  return <div className="space-y-3.5">
    <section className="org-banner org-welcome">
      <div className="relative z-10">
        <h1 className="text-[1.22rem] leading-[1.14] font-bold tracking-tight wrap-anywhere min-[390px]:text-[1.46rem]">
          Welcome back,<br />{organization.name}!
        </h1>
        <p className="mt-1.5 text-[.7rem] text-white/95 wrap-anywhere min-[390px]:text-xs">Manage your {subject} tuition.</p>
      </div>
      <BookStack subject={subject} />
    </section>
    <Resource resource={dashboard}>
      <Stats data={dashboard.data} onStudents={() => onView('students')} onHomework={() => onView('homework')} />
      {dashboard.data?.upcomingSpecial && <SpecialClass slot={dashboard.data.upcomingSpecial} />}
      <UpcomingClasses slots={dashboard.data?.upcomingClasses ?? []} onClasses={() => onView('classes')} subject={subject} />
    </Resource>
  </div>
}

function DashboardSheet({ panel, onClose, organization, onCreate, onAddStudent, onLearning, onLessonPlans, onHomework, onDetails, onSubject }) {
  const dialog = useRef(null)
  const quickActions = panel === 'actions'
  useEffect(() => {
    const element = dialog.current
    function open() {
      if (!element.open) element.showModal()
    }
    if (quickActions && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const timer = window.setTimeout(open, quickActionsDelay)
      return () => window.clearTimeout(timer)
    }
    open()
  }, [quickActions])

  function closeOnBackdrop(event) {
    if (event.target !== event.currentTarget) return
    const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      event.currentTarget.close()
    }
  }

  const title = { more: 'More', actions: 'Quick actions', alerts: 'Notifications', details: 'Organization details' }[panel]
  return <dialog ref={dialog} onClose={onClose} onClick={quickActions ? closeOnBackdrop : undefined}
    aria-labelledby="org-sheet-title" className={quickActions ? 'org-sheet org-quick-sheet' : 'org-sheet'}>
    <header className="mb-3 flex items-center justify-between gap-2">
      <h2 id="org-sheet-title" className="text-lg font-bold">{title}</h2>
      <form method="dialog"><button type="submit" className="org-icon-button" aria-label="Close"><X size={20} /></button></form>
    </header>
    {panel === 'alerts' && <p className="pb-2 text-sm text-secondary">No notifications to display.</p>}
    {panel === 'details' && <Rows values={[
      ['Organization', organization?.name], ['Organization code', organization?.organizationCode],
      ['Type', pretty(organization?.type)], ['Primary subject', organization?.primarySubject || 'English'],
      ['Mobile', organization?.mobile], ['Email', organization?.email],
    ]} />}
    {panel === 'actions' && <div className="grid gap-2">
      {organization && <Action onClick={onCreate}><Plus size={17} aria-hidden="true" /> Create class</Action>}
      {organization && <Action quiet onClick={onAddStudent}><UsersRound size={17} className="mr-2" aria-hidden="true" /> Add student</Action>}
      {organization && <Action quiet onClick={onLessonPlans}><ClipboardPenLine size={17} className="mr-2" aria-hidden="true" /> Add lesson plan</Action>}
      <Action quiet onClick={onDetails}>View organization details</Action>
    </div>}
    {panel === 'more' && <div className="grid gap-1">
      {organization && <button type="button" onClick={onSubject} className="org-menu-action"><Settings size={18} aria-hidden="true" /> Primary subject</button>}
      {organization && <button type="button" onClick={onLessonPlans} className="org-menu-action"><ClipboardPenLine size={18} aria-hidden="true" /> Lesson Plans</button>}
      {organization && <button type="button" onClick={onHomework} className="org-menu-action"><ClipboardPenLine size={18} aria-hidden="true" /> Homework</button>}
      {organization && <button type="button" onClick={onLearning} className="org-menu-action"><BookOpen size={18} aria-hidden="true" /> Learning content</button>}
      <Link to="/change-password" className="org-menu-action"><Settings size={18} aria-hidden="true" /> Change password</Link>
      <button type="button" className="org-menu-action" onClick={() => signOut().catch((error) => toast.error(error.message))}>
        <LogOut size={18} aria-hidden="true" /> Log out
      </button>
    </div>}
  </dialog>
}

function BottomNavigation({ view, panel, onView, onPanel }) {
  let activeTab = 0
  if (['classes', 'class-types', 'create', 'edit-class'].includes(view)) activeTab = 1
  if (['students', 'add-student'].includes(view)) activeTab = 3
  if (panel === 'more' || ['subject', 'learning', 'lesson-plans', 'homework'].includes(view)) activeTab = 4

  return <nav className="org-bottom-nav" aria-label="Organization navigation" style={{ '--org-active-tab': activeTab }}>
    <PortalNavButton icon={House} label="Home" active={activeTab === 0} onClick={() => onView('home')} />
    <PortalNavButton icon={CalendarDays} label="Classes" active={activeTab === 1} onClick={() => onView('classes')} />
    <button type="button" className="org-nav-add" aria-label="Quick actions" aria-haspopup="dialog" aria-expanded={panel === 'actions'}
      onClick={() => onPanel(panel === 'actions' ? null : 'actions')}>
      <Plus size={30} strokeWidth={2.25} aria-hidden="true" />
    </button>
    <PortalNavButton icon={UsersRound} label="Students" active={activeTab === 3} onClick={() => onView('students')} />
    <PortalNavButton icon={Ellipsis} label="More" active={activeTab === 4}
      aria-haspopup="dialog" aria-expanded={panel === 'more'} onClick={() => onPanel('more')} />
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

  return <div className="org-app" style={{ '--org-quick-duration': `${quickActionsDelay}ms` }}>
    {view === 'classes' ? <header className="org-top-bar org-page-bar">
      <button type="button" onClick={() => showView('home')} className="org-icon-button" aria-label="Back to home">
        <ArrowLeft size={23} aria-hidden="true" />
      </button>
      <h1 id="organization-batches" className="text-center text-lg font-bold">Classes & Batches</h1>
    </header> : <header className="org-top-bar">
      <button type="button" onClick={() => setPanel('details')} className="flex min-h-11 min-w-0 items-center justify-start gap-2 justify-self-start px-1 text-left" aria-label="View organization details">
        <BookOpen size={29} strokeWidth={1.65} fill="#9b66e8" className="shrink-0 text-violet-800" aria-hidden="true" />
        <span className="min-w-0"><span className="block truncate text-base leading-tight font-bold tracking-tight min-[390px]:text-lg">Lexora</span>
          <span className="block text-[.67rem] leading-tight text-primary-dark min-[390px]:text-xs">Organization Portal</span></span>
      </button>
      <button type="button" onClick={() => setPanel('alerts')} aria-label="Notifications" className="org-icon-button"><Bell size={23} aria-hidden="true" /></button>
    </header>}
    <main className="org-main">
      <Resource resource={workspaces}>
        {workspaces.data?.length > 1 && <div className="mb-3">
          <Field id="workspace" label="Organization" options={recordsFor(workspaces.data)} value={organization._id}
            onChange={(event) => { setSelected(event.target.value); showView('home') }} />
        </div>}
        {organization ? <Workspace key={organization._id} organization={organization} view={view} onView={showView} onWorkspaceChanged={workspaces.retry} /> :
          <section className="org-class-list p-4">{view !== 'classes' && <h1 className="text-lg font-bold">Organization dashboard</h1>}
            <p className="mt-2 text-sm text-secondary">No active organization is assigned to this account.</p></section>}
      </Resource>
    </main>
    <BottomNavigation view={view} panel={panel} onView={showView} onPanel={setPanel} />
    {panel && <DashboardSheet key={panel} panel={panel} onClose={() => setPanel(null)} organization={organization} onDetails={() => setPanel('details')}
      onCreate={() => { setPanel(null); showView('create') }}
      onAddStudent={() => { setPanel(null); showView('add-student') }}
      onLessonPlans={() => { setPanel(null); showView('lesson-plans') }}
      onHomework={() => { setPanel(null); showView('homework') }}
      onSubject={() => { setPanel(null); showView('subject') }}
      onLearning={() => { setPanel(null); showView('learning') }} />}
  </div>
}
