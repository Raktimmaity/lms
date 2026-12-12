import {
  ArrowLeft, ArrowRight, Bell, BookOpen, CalendarDays, ChevronDown, ChevronRight, ClipboardList, ClipboardPenLine,
  Ellipsis, House, Info, Layers3, LayoutGrid, List, LogOut, MessageCircle, MessageSquareText, Pencil, Plus, ReceiptText, Settings, Star, Trash2, UsersRound, WalletCards, X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Field } from '../../components/admin/fields.jsx'
import { Action, Pagination, Resource, Rows, Status } from '../../components/admin/ui.jsx'
import { LessonDate } from '../../components/common/LessonSummary.jsx'
import { formatTime } from '../../components/common/formatTime.js'
import PortalNavButton from '../../components/common/PortalNavButton.jsx'
import LessonDoubts from '../../components/common/LessonDoubts.jsx'
import { classTypeLabel, pretty, recordsFor } from '../../components/admin/options.js'
import { useList, useResource } from '../../hooks/useResource.js'
import { request, signOut } from '../../services/api.js'
import BatchForm from '../super-admin/batches/BatchForm.jsx'
import Students, { AddStudent } from './Students.jsx'
import LearningContent from './LearningContent.jsx'
import Homework from './Homework.jsx'
import MonthlyCollection from './MonthlyCollection.jsx'
import ClassTypes from './ClassTypes.jsx'
import ClassFeedback from './ClassFeedback.jsx'
import SubjectSettings from './SubjectSettings.jsx'
import ClassLessonPlans, { LessonPlansMenu } from './ClassLessonPlans.jsx'
import './organizationDashboard.css'

const metrics = [
  { label: 'Total Students', icon: UsersRound, tone: 'blue', key: 'totalStudents', view: 'students' },
  { label: 'Active Batches', icon: Layers3, tone: 'purple', key: 'activeBatches', view: 'active-batches' },
  { label: 'Upcoming Classes', icon: CalendarDays, tone: 'cyan', key: 'upcomingCount', view: 'upcoming-classes' },
  { label: 'Homework', icon: ClipboardPenLine, tone: 'orange', key: 'totalHomework', view: 'homework' },
  { label: 'Monthly Collection', icon: WalletCards, tone: 'green', key: 'monthlyCollection', view: 'monthly-collection', money: true },
  { label: 'Pending Fees', icon: ReceiptText, tone: 'pink', key: 'pendingFees', view: 'pending-fees', money: true },
]
const dashboardViews = new Set(['classes', 'lesson-plans', 'class-tests', 'student-doubts', 'feedback', ...metrics.map(({ view }) => view)])
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const quickActionsDelay = 180

function formatSlot(slot) {
  return `${pretty(slot.weekday).slice(0, 3)}, ${formatTime(slot.startTime)}`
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

function Stats({ data, onOpen }) {
  return <dl className="grid grid-cols-2 gap-x-2.5 gap-y-2">
    {metrics.map(({ label, icon: Icon, tone, key, money, view }) => (
      <div key={label} className={`org-stat relative org-tone-${tone}`}>
        <span className="org-stat-icon"><Icon aria-hidden="true" size={25} strokeWidth={2.35} /></span>
        <div className="min-w-0">
          <dt className="text-[.69rem] leading-tight font-semibold min-[390px]:text-xs">
            <button type="button" aria-describedby={`dashboard-stat-${key}`} onClick={() => onOpen(view)}
              className="cursor-pointer text-left after:absolute after:inset-0 hover:underline">{label}</button>
          </dt>
          <dd id={`dashboard-stat-${key}`} className={money ? 'org-stat-value org-stat-money' : 'org-stat-value'}>
            {money && Number.isFinite(data?.[key]) ? rupees.format(data[key]) : data?.[key] ?? '—'}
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
  return <section aria-labelledby={onClasses ? 'upcoming-title' : 'upcoming-classes-title'}>
    {onClasses && <div className="mb-1 flex items-center justify-between gap-2 px-0.5">
      <h2 id="upcoming-title" className="text-lg font-bold tracking-tight min-[390px]:text-xl">Upcoming Classes</h2>
      <button type="button" onClick={onClasses} className="flex min-h-11 shrink-0 items-center gap-1 px-1 text-xs font-semibold text-indigo-800">
        View All <ArrowRight size={14} aria-hidden="true" />
      </button>
    </div>}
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

function BatchList({ dashboard, page, setPage, onOpen, subject, layout, setLayout }) {
  const batches = dashboard.data?.batches
  const showGrid = layout === 'grid'
  const LayoutIcon = showGrid ? List : LayoutGrid
  const layoutAction = showGrid ? 'Switch to list view' : 'Switch to grid view'
  return <section aria-labelledby="organization-batches">
    <div className="mb-2 flex justify-end">
      <button type="button" aria-label={layoutAction} title={layoutAction} onClick={() => setLayout(showGrid ? 'list' : 'grid')}
        className="grid size-11 place-items-center rounded-lg border border-border bg-white text-primary-dark hover:bg-primary-light focus-visible:outline-2 focus-visible:outline-primary">
        <LayoutIcon size={20} aria-hidden="true" />
      </button>
    </div>
    <Resource resource={dashboard} empty={batches?.items.length === 0}>
      <ul className={layout === 'grid' ? 'grid grid-cols-2 gap-2' : 'space-y-2'}>
        {batches?.items.map((batch) => (
          <li key={batch._id} className="org-class-list min-w-0">
            <button type="button" className={`org-class-row w-full text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${layout === 'grid' ? 'flex-wrap' : ''}`}
              aria-label={`View details for ${batch.name}`} onClick={() => onOpen(batch)}>
              <span className="org-class-icon org-tone-purple"><Layers3 size={20} aria-hidden="true" /></span>
              <span className={`min-w-0 flex-1 text-sm font-bold wrap-anywhere ${layout === 'grid' ? 'order-1 basis-full' : ''}`}>
                {batch.name}<span className="block text-xs font-medium text-secondary">{classTypeLabel(batch, subject)}</span>
              </span>
              <span className={layout === 'grid' ? 'order-2 basis-full' : 'shrink-0'}><Status value={batch.status} /></span>
              <ChevronRight size={18} className="ml-auto shrink-0 text-primary-dark" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </Resource>
    <Pagination list={{ data: batches, page, setPage }} />
  </section>
}

function BatchActions({ saving, onEdit, onDelete }) {
  const menu = useRef(null)
  const trigger = useRef(null)

  function close() {
    menu.current.open = false
    trigger.current.focus()
  }

  return <details ref={menu} className="relative shrink-0" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
  }} onKeyDown={(event) => {
    if (event.key === 'Escape' && menu.current.open) close()
  }}>
    <summary ref={trigger} aria-label="Class actions"
      className="org-icon-button list-none focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
      <Ellipsis size={22} className="rotate-90" aria-hidden="true" />
    </summary>
    <div className="absolute top-full right-0 z-30 mt-1 w-40 rounded-xl border border-border bg-white p-1 shadow-lg">
      <button type="button" disabled={Boolean(saving)} className="org-menu-action w-full text-left disabled:opacity-50" onClick={() => { close(); onEdit() }}>
        <Pencil size={17} aria-hidden="true" /> Edit class
      </button>
      <button type="button" disabled={Boolean(saving)} className="org-menu-action w-full text-left text-red-600 disabled:opacity-50" onClick={() => { close(); onDelete() }}>
        <Trash2 size={17} aria-hidden="true" /> Delete class
      </button>
    </div>
  </details>
}

function BatchDetails({ batch, workspacePath, onChanged, updateStatus, saving, onEdit, onDelete, showFees, subject }) {
  const feeDialog = useRef(null)
  const active = batch.status === 'ACTIVE'
  const monthlyFee = rupees.format(batch.monthlyFee ?? 0)
  return <div className="space-y-3">
    <section aria-labelledby="batch-name" className="org-class-list org-batch-overview space-y-3 p-4">
      <div className="flex items-start gap-2">
        <span className="org-class-icon org-tone-purple shrink-0"><Layers3 size={20} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1">
          <h2 id="batch-name" className="text-lg leading-tight font-bold wrap-anywhere">{batch.name}</h2>
          <div className="flex flex-wrap items-center gap-x-2 text-sm text-secondary">
            <span className="wrap-anywhere">{classTypeLabel(batch, subject)}</span>
            {showFees && <span className="inline-flex items-center gap-1">
              <span aria-hidden="true">·</span>
              <span className="font-semibold whitespace-nowrap text-black">{monthlyFee}</span>
              <button type="button" aria-label="Monthly fee information" aria-haspopup="dialog"
                className="inline-flex size-8 items-center justify-start rounded-lg text-primary focus-visible:outline-2 focus-visible:outline-primary"
                onClick={() => feeDialog.current.showModal()}>
                <Info size={17} aria-hidden="true" />
              </button>
            </span>}
          </div>
        </div>
        <button type="button" role="switch" aria-label="Class active" aria-checked={active} disabled={Boolean(saving)}
          onClick={() => updateStatus(batch)}
          className="group inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg text-sm font-semibold focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60">
          <span aria-hidden="true">{active ? 'Active' : 'Inactive'}</span>
          <span aria-hidden="true" className="relative h-6 w-11 rounded-full bg-slate-500 group-aria-checked:bg-green-600">
            <span className="absolute top-0.5 left-0.5 size-5 rounded-full bg-white motion-safe:transition-transform group-aria-checked:translate-x-5" />
          </span>
        </button>
        <BatchActions saving={saving} onEdit={onEdit} onDelete={() => onDelete(batch)} />
      </div>
      {showFees && <dialog ref={feeDialog} aria-labelledby="batch-fee-title"
        className="org-fee-dialog fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-white p-4 text-heading shadow-xl">
        <div className="flex items-center justify-between gap-2">
          <h3 id="batch-fee-title" className="font-bold">Monthly fee information</h3>
          <button type="button" aria-label="Close fee information" className="org-icon-button"
            onClick={() => feeDialog.current.close()}>
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <Rows values={[['Monthly fee per student', monthlyFee]]} />
      </dialog>}
      <section aria-labelledby="batch-schedule" className="space-y-2 border-t border-border pt-3">
        <h3 id="batch-schedule" className="flex items-center gap-2 font-bold"><CalendarDays size={18} className="text-primary" aria-hidden="true" />Weekly schedule</h3>
        <ul className="divide-y divide-border text-sm">
          {batch.schedule.map((slot) => <li key={`${slot.weekday}-${slot.startTime}`} className="flex flex-wrap justify-between gap-x-2 py-2">
            <span className="font-medium">{pretty(slot.weekday)}</span><span className="text-secondary">{formatTime(slot.startTime)} – {formatTime(slot.endTime)}</span>
          </li>)}
        </ul>
      </section>
    </section>
    <div className="org-class-list overflow-visible! p-4">
      <ClassLessonPlans batch={batch} workspacePath={workspacePath} onChanged={onChanged} />
    </div>
  </div>
}

function Workspace({ organization, view, onView, onWorkspaceChanged, studentActions, studentListView }) {
  const [page, setPage] = useState(1)
  const [batchLayout, setBatchLayout] = useState('list')
  const [studentPage, setStudentPage] = useState(1)
  const [pendingFeesPage, setPendingFeesPage] = useState(1)
  const [saving, setSaving] = useState(null)
  const [selectedBatch, setSelectedBatch] = useState(null)
  const path = `/organization/workspaces/${organization._id}`
  const doubts = useList(view === 'student-doubts' ? `${path}/doubts` : null)
  const subject = organization.primarySubject || 'English'
  const dashboardQuery = new URLSearchParams({ page })
  if (view === 'active-batches') dashboardQuery.set('batchStatus', 'ACTIVE')
  if (view === 'upcoming-classes') dashboardQuery.set('allUpcoming', 'true')
  const dashboard = useResource(`${path}/dashboard?${dashboardQuery}`)

  function openStat(next) {
    if (next === 'active-batches') setPage(1)
    if (next === 'students') setStudentPage(1)
    if (next === 'pending-fees') setPendingFeesPage(1)
    onView(next)
  }

  async function updateStatus(batch) {
    setSaving(batch._id)
    try {
      const status = batch.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
      await request(`${path}/batches/${batch._id}/status`, { method: 'patch', data: { status } })
      setSelectedBatch({ ...batch, status })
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
      setSelectedBatch(null)
      onView('classes')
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
    return <BatchForm key={batch?._id ?? 'new'} workspace={organization} item={batch} onSaved={(saved) => {
      if (batch) setSelectedBatch({ ...batch, ...saved })
      else setPage(1)
      dashboard.retry()
      onView(batch ? 'class-details' : 'classes')
    }} />
  }

  if (view === 'add-student') {
    return <AddStudent path={path} onClasses={() => onView('classes')} onSaved={() => {
      setStudentPage(1)
      dashboard.retry()
      onView('students')
    }} />
  }

  if (view === 'learning') return <LearningContent path={path} />
  if (view === 'student-doubts') return <LessonDoubts path={`${path}/doubts`} doubts={doubts} teacher />
  if (view === 'feedback') return <ClassFeedback path={path} />

  if (view === 'lesson-plans' || view === 'add-lesson-plan') {
    return <LessonPlansMenu path={path} onChanged={dashboard.retry} onBack={() => onView('home')}
      adding={view === 'add-lesson-plan'} onAdd={() => onView('add-lesson-plan')} onCloseAdd={() => onView('lesson-plans')} />
  }
  if (view === 'homework' || view === 'class-tests') return <Homework key={view} path={path}
    classTests={view === 'class-tests'} onChanged={dashboard.retry} onBack={() => onView('home')} />
  if (view === 'monthly-collection') return <MonthlyCollection path={path} />
  if (view === 'upcoming-classes') return <Resource resource={dashboard}>
    <UpcomingClasses slots={dashboard.data?.upcomingClasses ?? []} subject={subject} />
  </Resource>
  if (view === 'class-types' || view === 'add-class-type') {
    return <ClassTypes workspacePath={path} subject={subject} adding={view === 'add-class-type'}
      onCloseForm={() => onView('class-types')} />
  }
  if (view === 'subject') return <SubjectSettings path={path} subject={subject} onCancel={() => onView('home')} onSaved={() => {
    onWorkspaceChanged()
    onView('home')
  }} />

  if (view === 'students' || view === 'pending-fees' || view === 'student-profile') {
    const pending = studentListView === 'pending-fees'
    return <Students key={studentListView} path={path} page={pending ? pendingFeesPage : studentPage}
      setPage={pending ? setPendingFeesPage : setStudentPage} initialFeeStatus={pending ? 'pending' : ''}
      onAdd={() => onView('add-student')}
      onChange={dashboard.retry} actionsContainer={studentActions} profileView={view === 'student-profile'}
      onProfile={() => onView('student-profile')} onBack={() => onView(studentListView)} />
  }

  if (view === 'classes' || view === 'active-batches') {
    return <BatchList dashboard={dashboard} page={page} setPage={setPage} layout={batchLayout} setLayout={setBatchLayout}
      onOpen={(batch) => {
        setSelectedBatch(batch)
        onView('class-details')
      }} subject={subject} />
  }

  if (view === 'class-details' && selectedBatch) {
    const batch = dashboard.data?.batches?.items.find(({ _id }) => _id === selectedBatch._id) ?? selectedBatch
    return <BatchDetails batch={batch} workspacePath={path} onChanged={dashboard.retry} updateStatus={updateStatus} saving={saving}
      onEdit={() => {
        setSelectedBatch(batch)
        onView('edit-class')
      }} onDelete={deleteClass} subject={subject} showFees={organization.type !== 'SCHOOL'} />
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
      <Stats data={dashboard.data} onOpen={openStat} />
      {dashboard.data?.upcomingSpecial && <SpecialClass slot={dashboard.data.upcomingSpecial} />}
      <UpcomingClasses slots={dashboard.data?.upcomingClasses ?? []} onClasses={() => onView('upcoming-classes')} subject={subject} />
    </Resource>
  </div>
}

function DashboardSheet({ panel, onClose, organization, onCreate, onAddStudent, onLearning, onLessonPlans, onAddLessonPlan, onHomework, onClassTests, onDoubts, onFeedback, onDetails, onSubject }) {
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
      {organization && <Action quiet onClick={onAddLessonPlan}><ClipboardPenLine size={17} className="mr-2" aria-hidden="true" /> Add lesson plan</Action>}
      <Action quiet onClick={onDetails}>View organization details</Action>
    </div>}
    {panel === 'more' && <div className="grid gap-1">
      {organization && <button type="button" onClick={onSubject} className="org-menu-action"><Settings size={18} aria-hidden="true" /> Primary subject</button>}
      {organization && <button type="button" onClick={onLessonPlans} className="org-menu-action"><ClipboardPenLine size={18} aria-hidden="true" /> Lesson Plans</button>}
      {organization && <button type="button" onClick={onDoubts} className="org-menu-action"><MessageCircle size={18} aria-hidden="true" /> Student Doubts</button>}
      {organization && <button type="button" onClick={onFeedback} className="org-menu-action"><MessageSquareText size={18} aria-hidden="true" /> Feedback</button>}
      {organization && <button type="button" onClick={onHomework} className="org-menu-action"><ClipboardPenLine size={18} aria-hidden="true" /> Homework</button>}
      {organization && <button type="button" onClick={onClassTests} className="org-menu-action"><ClipboardList size={18} aria-hidden="true" /> Class Tests</button>}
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
  if (['classes', 'active-batches', 'upcoming-classes', 'class-types', 'add-class-type', 'create', 'edit-class', 'class-details'].includes(view)) activeTab = 1
  if (['students', 'pending-fees', 'add-student', 'student-profile'].includes(view)) activeTab = 3
  if (panel === 'more' || ['subject', 'learning', 'lesson-plans', 'add-lesson-plan', 'homework', 'class-tests', 'monthly-collection', 'student-doubts', 'feedback'].includes(view)) activeTab = 4

  return <nav className="org-bottom-nav portal-nav-slider" aria-label="Organization navigation" style={{ '--portal-tab-count': 5, '--portal-active-tab': activeTab }}>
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

function ClassCreateMenu({ onNavigate }) {
  const menu = useRef(null)
  const trigger = useRef(null)

  function choose(view) {
    menu.current.open = false
    onNavigate(view)
  }

  return <details ref={menu} className="relative" onBlur={(event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
  }} onKeyDown={(event) => {
    if (event.key === 'Escape' && menu.current.open) {
      menu.current.open = false
      trigger.current.focus()
    }
  }}>
    <summary ref={trigger} className="flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-xl bg-primary-dark px-2.5 text-sm font-semibold text-white hover:bg-primary">
      <Plus size={16} aria-hidden="true" /> Create <ChevronDown size={14} aria-hidden="true" />
    </summary>
    <div className="absolute top-full right-0 z-30 mt-1 w-40 rounded-xl border border-border bg-white p-1 shadow-lg">
      <button type="button" className="org-menu-action w-full text-left" onClick={() => choose('class-types')}>
        <Layers3 size={17} aria-hidden="true" /> Class types
      </button>
      <button type="button" className="org-menu-action w-full text-left" onClick={() => choose('create')}>
        <CalendarDays size={17} aria-hidden="true" /> Create class
      </button>
    </div>
  </details>
}

export default function OrganizationDashboard() {
  const workspaces = useResource('/organization/workspaces')
  const [searchParams, setSearchParams] = useSearchParams()
  const urlView = searchParams.get('view')
  const dashboardView = dashboardViews.has(urlView) ? urlView : 'home'
  const [selected, setSelected] = useState(() => dashboardView === 'home' ? '' : searchParams.get('workspace') ?? '')
  const [viewOverride, setViewOverride] = useState(null)
  const view = viewOverride ?? dashboardView
  const [panel, setPanel] = useState(null)
  const [studentActions, setStudentActions] = useState(null)
  const organization = workspaces.data?.find(({ _id }) => _id === selected) ?? workspaces.data?.[0]
  const studentListView = dashboardView === 'pending-fees' ? 'pending-fees' : 'students'
  const classListView = dashboardView === 'active-batches' ? 'active-batches' : 'classes'
  const classesView = view === 'classes' || view === 'active-batches'
  const classTypesView = view === 'class-types' || view === 'add-class-type'
  const createClassView = view === 'create'
  const editClassView = view === 'edit-class'
  const classDetailsView = view === 'class-details'
  const studentPageTitles = { students: 'Students', 'pending-fees': 'Pending Fees', 'add-student': 'Add New Student', 'student-profile': 'Student Profile' }
  const reportTitle = { 'upcoming-classes': 'Upcoming Classes', 'monthly-collection': 'Monthly Collection', 'student-doubts': 'Student Doubts', feedback: 'Feedback' }[view]
  const backView = editClassView ? 'class-details' : view === 'add-class-type' ? 'class-types' : classListView
  const backLabel = editClassView ? 'Back to batch details' : view === 'add-class-type' ? 'Back to class types' : 'Back to classes'

  function showView(next) {
    let routeView = 'home'
    if (dashboardViews.has(next)) routeView = next
    else if (next === 'add-lesson-plan') routeView = 'lesson-plans'
    else if (next === 'add-student' || next === 'student-profile') routeView = studentListView
    else if (next === 'class-details' || next === 'edit-class') routeView = classListView

    setViewOverride(next === routeView ? null : next)
    const nextParams = new URLSearchParams(searchParams)
    if (routeView !== 'home') {
      nextParams.set('view', routeView)
      if (organization?._id) nextParams.set('workspace', organization._id)
    } else if (dashboardView !== 'home') {
      nextParams.delete('view')
      nextParams.delete('workspace')
    }
    if (nextParams.toString() !== searchParams.toString()) setSearchParams(nextParams, { replace: true })
    window.scrollTo(0, 0)
  }

  return <div className="org-app" style={{ '--org-quick-duration': `${quickActionsDelay}ms` }}>
    {['homework', 'class-tests', 'lesson-plans', 'add-lesson-plan'].includes(view) ? null : classesView ? <header className="org-top-bar org-page-bar org-classes-bar">
      <button type="button" onClick={() => showView('home')} className="org-icon-button org-back-button" aria-label="Back to home">
        <ArrowLeft size={23} aria-hidden="true" />
      </button>
      <h1 id="organization-batches" className="text-left text-base leading-tight font-bold min-[390px]:text-lg">
        {view === 'active-batches' ? 'Active Batches' : 'Classes & Batches'}
      </h1>
      {organization && <ClassCreateMenu onNavigate={showView} />}
    </header> : reportTitle ? <header className="org-top-bar org-page-bar">
      <button type="button" onClick={() => showView('home')} className="org-icon-button org-back-button" aria-label="Back to home">
        <ArrowLeft size={23} aria-hidden="true" />
      </button>
      <h1 id={`${view}-title`} className="text-base font-bold min-[390px]:text-lg">{reportTitle}</h1>
    </header> : (classTypesView || createClassView || editClassView || classDetailsView) ? <header className="org-top-bar org-page-bar org-classes-bar">
      <button type="button" onClick={() => showView(backView)}
        className="org-icon-button org-back-button" aria-label={backLabel}>
        <ArrowLeft size={23} aria-hidden="true" />
      </button>
      <h1 className="text-left text-base leading-tight font-bold min-[390px]:text-lg">
        {classDetailsView ? 'Batch Details' : createClassView ? 'Create Class' : editClassView ? 'Edit Class' : view === 'add-class-type' ? 'Add Class Type' : 'Class Types'}
      </h1>
      {organization && view === 'class-types' && <Action onClick={() => showView('add-class-type')}>Add class type</Action>}
    </header> : studentPageTitles[view] ? <header className="org-top-bar org-page-bar org-classes-bar">
      <button type="button" onClick={() => showView(view === studentListView ? 'home' : studentListView)}
        className="org-icon-button org-back-button" aria-label={view === studentListView ? 'Back to home' : 'Back to students'}>
        <ArrowLeft size={23} aria-hidden="true" />
      </button>
      <h1 id={view === 'pending-fees' ? 'students-title' : `${view}-title`}
        className="text-left text-base leading-tight font-bold min-[390px]:text-lg">
        {studentPageTitles[view]}
      </h1>
      {view === studentListView && <div ref={setStudentActions} className="flex flex-wrap justify-end gap-2 max-[389px]:col-span-3" />}
    </header> : <header className="org-top-bar">
      <button type="button" onClick={() => setPanel('details')} className="flex min-h-11 min-w-0 items-center justify-start gap-2 justify-self-start px-1 text-left" aria-label="View organization details">
        <BookOpen size={29} strokeWidth={1.65} fill="#9b66e8" className="shrink-0 text-violet-800" aria-hidden="true" />
        <span className="min-w-0">{organization && <span className="block truncate text-base leading-tight font-bold tracking-tight min-[390px]:text-lg">{organization.name}</span>}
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
        {organization ? <Workspace key={organization._id} organization={organization} view={view} onView={showView}
          onWorkspaceChanged={workspaces.retry} studentActions={studentActions} studentListView={studentListView} /> :
          <section className="org-class-list p-4">{!classesView && !classTypesView && !createClassView && <h1 className="text-lg font-bold">Organization dashboard</h1>}
            <p className="mt-2 text-sm text-secondary">No active organization is assigned to this account.</p></section>}
      </Resource>
    </main>
    <BottomNavigation view={view} panel={panel} onView={showView} onPanel={setPanel} />
    {panel && <DashboardSheet key={panel} panel={panel} onClose={() => setPanel(null)} organization={organization} onDetails={() => setPanel('details')}
      onCreate={() => { setPanel(null); showView('create') }}
      onAddStudent={() => { setPanel(null); showView('add-student') }}
      onLessonPlans={() => { setPanel(null); showView('lesson-plans') }}
      onDoubts={() => { setPanel(null); showView('student-doubts') }}
      onFeedback={() => { setPanel(null); showView('feedback') }}
      onAddLessonPlan={() => { setPanel(null); showView('add-lesson-plan') }}
      onHomework={() => { setPanel(null); showView('homework') }}
      onClassTests={() => { setPanel(null); showView('class-tests') }}
      onSubject={() => { setPanel(null); showView('subject') }}
      onLearning={() => { setPanel(null); showView('learning') }} />}
  </div>
}
