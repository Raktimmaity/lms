import {
  ArrowLeft, ArrowRight, Bell, BookOpen, CalendarDays, ChevronDown, ChevronRight, CircleUserRound, ClipboardList, ClipboardPenLine,
  Ellipsis, House, Info, Layers3, LayoutGrid, MessageCircle, MessageSquareText, Moon, Pencil, Plus, Settings, Star, Sun, Trash2, UsersRound, X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import EmptyNotifications from '../../components/common/EmptyNotifications.jsx'
import toast from 'react-hot-toast'
import { Field } from '../../components/admin/fields.jsx'
import { Action, Resource, Rows } from '../../components/admin/ui.jsx'
import { LessonDate } from '../../components/common/LessonSummary.jsx'
import { formatTime } from '../../components/common/formatTime.js'
import { profileInitials } from '../../components/common/profileInitials.js'
import PortalNavButton from '../../components/common/PortalNavButton.jsx'
import LessonDoubts from '../../components/common/LessonDoubts.jsx'
import { classTypeLabel, pretty, recordsFor } from '../../components/admin/options.js'
import { useList, useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'
import BatchList, { RoomBadges } from './BatchList.jsx'
import { groupSchedule } from '../../components/batches/weeklySchedule.js'
import PrivateRoomInvitation from '../../components/batches/PrivateRoomInvitation.jsx'
import { batchAccessLabel, batchCategory } from '../../components/batches/batchPolicy.js'
import BatchForm from '../super-admin/batches/BatchForm.jsx'
import studyingArt from '../student/art/studying.png'
import Students, { AddStudent } from './Students.jsx'
import LearningContent from './LearningContent.jsx'
import Homework from './Homework.jsx'
import MonthlyCollection from './MonthlyCollection.jsx'
import Classes from './Classes.jsx'
import ClassTypes from './ClassTypes.jsx'
import DeleteDialog from './DeleteDialog.jsx'
import ClassFeedback from './ClassFeedback.jsx'
import SubjectSettings from './SubjectSettings.jsx'
import TeacherProfile from './TeacherProfile.jsx'
import ClassLessonPlans, { LessonPlansMenu } from './ClassLessonPlans.jsx'
import '../student/studentPortal.css'
import './organizationDashboard.css'

const metrics = [
  { label: 'Total Students', tone: 'blue', key: 'totalStudents', view: 'students' },
  { label: 'Active Batches', tone: 'purple', key: 'activeBatches', view: 'active-batches' },
  { label: 'Upcoming Classes', tone: 'cyan', key: 'upcomingCount', view: 'upcoming-classes' },
  { label: 'Homework', tone: 'orange', key: 'totalHomework', view: 'homework' },
  { label: 'Monthly Collection', tone: 'green', key: 'monthlyCollection', view: 'monthly-collection', money: true },
  { label: 'Pending Fees', tone: 'pink', key: 'pendingFees', view: 'pending-fees', money: true },
]
const metricIconPaths = {
  totalStudents: 'M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm8.5 1a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM3 20a6 6 0 1 1 12 0v1H3v-1Zm13.5 1v-1a7.5 7.5 0 0 0-2-5.1A4.7 4.7 0 0 1 22 19v2h-5.5Z',
  activeBatches: 'M12 2 2 7l10 5 10-5-10-5ZM2 11v2l10 5 10-5v-2l-10 5-10-5Zm0 5v2l10 5 10-5v-2l-10 5-10-5Z',
  upcomingCount: 'M7 2h2v3h6V2h2v3h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2V2ZM5 9v2h14V9H5Zm2 5v2h2v-2H7Zm4 0v2h2v-2h-2Zm4 0v2h2v-2h-2Zm-8 4v2h2v-2H7Zm4 0v2h2v-2h-2Z',
  totalHomework: 'M8 4a4 4 0 0 1 8 0h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2Zm2 0h4a2 2 0 0 0-4 0Zm-2 6v2h8v-2H8Zm0 5v2h8v-2H8Z',
  monthlyCollection: 'M5 3h13a2 2 0 0 1 2 2v1H5a1 1 0 0 0 0 2h15a2 2 0 0 1 2 2v2h-5a3 3 0 0 0 0 6h5v1a2 2 0 0 1-2 2H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm12 11h5v2h-5a1 1 0 0 1 0-2Z',
  pendingFees: 'M5 2l3 2 4-2 4 2 3-2v20l-3-2-4 2-4-2-3 2V2Zm3 5v2h8V7H8Zm0 4v2h8v-2H8Zm0 4v2h5v-2H8Z',
}
const moreItems = [
  { view: 'subject', label: 'Primary subject', Icon: Settings, tone: 'purple' },
  { view: 'lesson-plans', label: 'Lesson Plans', Icon: ClipboardPenLine, tone: 'blue' },
  { view: 'student-doubts', label: 'Student Doubts', Icon: MessageCircle, tone: 'green' },
  { view: 'feedback', label: 'Feedback', Icon: MessageSquareText, tone: 'pink' },
  { view: 'homework', label: 'Homework', Icon: ClipboardPenLine, tone: 'purple' },
  { view: 'class-tests', label: 'Class Tests', Icon: ClipboardList, tone: 'blue' },
  { view: 'learning', label: 'Learning content', Icon: BookOpen, tone: 'green' },
]
const quickActions = [
  { view: 'create', label: 'Create room', Icon: CalendarDays },
  { view: 'add-class-type', label: 'Add class type', Icon: Layers3 },
  { view: 'add-student', label: 'Add student', Icon: UsersRound },
  { view: 'add-lesson-plan', label: 'Add lesson plan', Icon: ClipboardPenLine },
  { view: 'add-homework', label: 'Add homework', Icon: ClipboardPenLine },
  { view: 'add-class-test', label: 'Create class test', Icon: ClipboardList },
]
const homeworkViews = ['homework', 'class-tests', 'add-homework', 'add-class-test']
const dashboardDataViews = new Set(['home', 'classes', 'active-batches', 'class-details', 'room-settings', 'upcoming-classes'])
const classViews = new Set(['classes', 'active-batches', 'upcoming-classes', 'class-types', 'add-class-type', 'grades', 'create'])
const dashboardViews = new Set(['notifications', 'more', 'subject', 'learning', ...classViews, 'lesson-plans', 'class-tests', 'student-doubts', 'feedback', 'profile', ...metrics.map(({ view }) => view)])

function restoredClassParams(key) {
  try {
    if (performance.getEntriesByType('navigation')[0]?.type !== 'reload' || window.location.search) return
    const params = new URLSearchParams(sessionStorage.getItem(key) ?? '')
    if (classViews.has(params.get('view'))) return params
  } catch {
    // The URL still works when tab storage is unavailable.
  }
}
const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const quickActionsDelay = 180

function formatSlot(slot) {
  return `${pretty(slot.weekday).slice(0, 3)}, ${formatTime(slot.startTime)}`
}

function OpenBook() {
  return <div className="org-open-book" aria-hidden="true">
    <span className="org-open-cover" /><span className="org-page org-page-left" /><span className="org-page org-page-right" />
    <Star className="org-book-star org-book-star-big" /><Star className="org-book-star org-book-star-small" />
  </div>
}

function Stats({ data, onOpen }) {
  return <dl className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-3">
    {metrics.map(({ label, tone, key, money, view }) => (
      <div key={label} className={`org-stat org-tone-${tone}`}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="size-6 shrink-0">
          <path fillRule="evenodd" d={metricIconPaths[key]} />
        </svg>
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

function BatchActions({ saving, onSettings, onEdit, onDelete }) {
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
      {onSettings && <button type="button" className="org-menu-action w-full text-left" onClick={() => { close(); onSettings() }}>
        <Settings size={16} aria-hidden="true" /> Settings
      </button>}
      <button type="button" disabled={Boolean(saving)} className="org-menu-action w-full text-left disabled:opacity-50" onClick={() => { close(); onEdit() }}>
        <Pencil size={17} aria-hidden="true" /> Edit class
      </button>
      <button type="button" aria-haspopup="dialog" disabled={Boolean(saving)} className="org-menu-action w-full text-left text-red-600 disabled:opacity-50" onClick={() => { close(); onDelete() }}>
        <Trash2 size={17} aria-hidden="true" /> Delete class
      </button>
    </div>
  </details>
}

function BatchDetails({ batch, workspacePath, onChanged, updateStatus, saving, onSettings, onEdit, onDelete, onManageStudents, showFees, subject }) {
  const feeDialog = useRef(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const active = batch.status === 'ACTIVE'
  const category = batchCategory(batch)
  const privateBatch = category === 'private'
  const monthlyFee = rupees.format(batch.monthlyFee ?? 0)
  const type = privateBatch ? batch.classTypeName : classTypeLabel(batch, subject)
  const subtitle = [batch.privateRoom?.schoolName, batch.className, batch.privateRoom?.section, type].filter(Boolean)
  const sessions = batch.schedule ?? []
  const card = 'rounded-2xl border border-border bg-surface p-4 shadow-sm'

  return <div className="space-y-3">
    <section aria-labelledby="batch-name" className={privateBatch
      ? 'space-y-4 rounded-2xl bg-linear-to-br from-violet-700 via-violet-800 to-indigo-950 p-4 text-white shadow-sm'
      : `${card} space-y-4`}>
      <div>
        <div className="-mt-2 -mr-2 flex flex-wrap items-center gap-2">
          <RoomBadges batch={batch} />
          <div className={privateBatch ? 'ml-auto rounded-xl bg-white/15 [&_summary]:text-white! [&_summary:hover]:bg-white/15!' : 'ml-auto flex items-center'}>
            {!privateBatch && <button type="button" role="switch" aria-label="Class active" aria-checked={active}
              disabled={Boolean(saving)} onClick={() => updateStatus(batch)}
              className="group grid h-11 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60">
              <span aria-hidden="true" className="relative h-6 w-11 rounded-full bg-slate-500 group-aria-checked:bg-green-600">
                <span className="absolute top-0.5 left-0.5 size-5 rounded-full bg-white motion-safe:transition-transform group-aria-checked:translate-x-5" />
              </span>
            </button>}
            <BatchActions onSettings={privateBatch ? onSettings : undefined} saving={saving} onEdit={onEdit} onDelete={() => setConfirmDelete(true)} />
            {confirmDelete && <DeleteDialog label="Delete class" onConfirm={() => onDelete(batch)} onClose={() => setConfirmDelete(false)}>
              This will permanently delete <strong className="text-heading">{batch.name}</strong>.
              {!privateBatch && ' Its schedule will be removed and future fees will stop.'}
              {' '}Past balances, payments, and submissions will be kept.
            </DeleteDialog>}
          </div>
        </div>
        <h2 id="batch-name" className={`mt-1 leading-tight font-bold wrap-anywhere ${privateBatch ? 'text-2xl' : 'text-xl text-heading'}`}>{batch.name}</h2>
        {subtitle.length > 0 && <p className={`mt-1 text-sm wrap-anywhere ${privateBatch ? 'text-violet-100' : 'text-secondary'}`}>{subtitle.join(' · ')}</p>}
      </div>
      {privateBatch ? <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/20 pt-3 text-sm font-medium">
        <span className="inline-flex items-center gap-2"><UsersRound size={17} aria-hidden="true" />
          {batch.participantCount ?? 0} {batch.participantCount === 1 ? 'participant' : 'participants'}
        </span>
        <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold">Invitation only</span>
      </div> : <dl className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-primary-light p-3 text-primary-dark">
          <dt className="flex items-center gap-1.5 text-xs font-semibold">
            <UsersRound size={15} aria-hidden="true" /> Students
          </dt>
          <dd className="mt-1 text-lg font-bold tabular-nums">{batch.participantCount ?? '—'}</dd>
        </div>
        {showFees ? <div className="relative rounded-xl bg-background p-3">
          <dt className="pr-5 text-xs font-semibold text-secondary">
            Monthly fee
            <button type="button" aria-label="Monthly fee information" aria-haspopup="dialog"
              className="absolute top-0 right-0 grid size-11 place-items-center rounded-xl text-primary-dark"
              onClick={() => feeDialog.current.showModal()}>
              <Info size={16} aria-hidden="true" />
            </button>
          </dt>
          <dd className="mt-1 text-lg font-bold tabular-nums wrap-anywhere">{monthlyFee}</dd>
        </div> : <div className="rounded-xl bg-background p-3">
          <dt className="text-xs font-semibold text-secondary">Sessions per week</dt>
          <dd className="mt-1 font-bold">{sessions.length}</dd>
        </div>}
      </dl>}
      {!privateBatch && <div className="space-y-2">
        <p className="text-xs font-medium text-secondary">Access · {batchAccessLabel(batch)}</p>
        <button type="button" onClick={category === 'regular' ? onManageStudents : onEdit}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-3 text-sm font-semibold text-white hover:bg-violet-700">
          {category === 'regular' ? 'See all students' : 'Manage access'} <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>}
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
    </section>
    {!privateBatch && <section aria-labelledby="batch-schedule" className={card}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="batch-schedule" className="flex items-center gap-2 font-bold">
          <CalendarDays size={18} className="text-primary-dark" aria-hidden="true" /> Weekly schedule
        </h3>
        <span className="text-xs text-secondary">India time (IST)</span>
      </div>
      {sessions.length ? <ul className="mt-2 divide-y divide-border">
        {groupSchedule(sessions).map(({ days, startTime, endTime }) =>
          <li key={startTime + endTime} className="flex flex-wrap items-center justify-between gap-2 py-3 last:pb-0">
            <div className="flex flex-wrap gap-1">
              {days.map((day) => <span key={day} title={pretty(day)}
                className="rounded-lg bg-primary-light px-2 py-1.5 text-xs font-bold text-primary-dark">{pretty(day).slice(0, 3)}</span>)}
            </div>
            <span className="text-sm font-semibold tabular-nums">{formatTime(startTime)} – {formatTime(endTime)}</span>
          </li>)}
      </ul> : <p className="mt-2 text-sm text-secondary">No sessions scheduled.</p>}
    </section>}
    {privateBatch && <PrivateRoomInvitation view="share" key={batch._id} path={`${workspacePath}/batches/${batch._id}/invitation`} onChanged={onChanged} />}
    <div className={card}>
      <ClassLessonPlans batch={batch} workspacePath={workspacePath} onChanged={onChanged} />
    </div>
  </div>
}

function Workspace({ organization, teacherName, view, onView, onWorkspaceChanged, studentActions, studentListView, studentBatchId, classStep, onClassStep }) {
  const [page, setPage] = useState(1)
  const [batchLayout, setBatchLayout] = useState('list')
  const [category, setCategory] = useState('')
  const [studentPage, setStudentPage] = useState(1)
  const [pendingFeesPage, setPendingFeesPage] = useState(1)
  const [saving, setSaving] = useState(null)
  const [selectedBatch, setSelectedBatch] = useState(null)
  const path = `/organization/workspaces/${organization._id}`
  const doubts = useList(view === 'student-doubts' ? `${path}/doubts` : null)
  const subject = organization.primarySubject || 'English'
  const dashboardQuery = new URLSearchParams({ page: view === 'home' || view === 'upcoming-classes' ? 1 : page })
  if (view === 'home') dashboardQuery.set('summaryOnly', 'true')
  if (['classes', 'active-batches', 'class-details', 'room-settings'].includes(view)) {
    dashboardQuery.set('includeRosterCounts', 'true')
    if (category) dashboardQuery.set('batchType', category)
  }
  if (view === 'active-batches') dashboardQuery.set('batchStatus', 'ACTIVE')
  if (view === 'upcoming-classes') dashboardQuery.set('allUpcoming', 'true')
  const dashboard = useResource(dashboardDataViews.has(view) ? `${path}/dashboard?${dashboardQuery}` : null)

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
    await request(`${path}/batches/${batch._id}`, { method: 'delete' })
    toast.success('Class permanently deleted.')
    setSelectedBatch(null)
    onView('classes')
    setPage(1)
    dashboard.retry()
  }

  if (view === 'create' || (view === 'edit-class' && selectedBatch)) {
    const batch = view === 'edit-class' ? selectedBatch : undefined
    return <BatchForm key={batch?._id ?? 'new'} workspace={organization} item={batch} onView={onView} step={classStep} onStep={onClassStep} onSaved={(saved) => {
      if (batch) setSelectedBatch({ ...batch, ...saved })
      else {
        setCategory('')
        setPage(1)
      }
      dashboard.retry()
      onView(batch ? 'class-details' : 'classes')
    }} />
  }

  if (view === 'add-student') {
    return <AddStudent path={path} initialBatchId={studentBatchId} onGrades={() => onView('grades')} onCreate={() => onView('create')} onSaved={() => {
      setStudentPage(1)
      dashboard.retry()
      onView('students')
    }} />
  }

  if (view === 'learning') return <LearningContent path={path} onBack={() => onView('more')} />
  if (view === 'student-doubts') return <LessonDoubts path={`${path}/doubts`} doubts={doubts} teacher />
  if (view === 'feedback') return <ClassFeedback path={path} />

  if (view === 'lesson-plans' || view === 'add-lesson-plan') {
    return <LessonPlansMenu path={path} onChanged={dashboard.retry} onBack={() => onView('more')} backLabel="Back to More"
      adding={view === 'add-lesson-plan'} onAdd={() => onView('add-lesson-plan')} onCloseAdd={() => onView('lesson-plans')} />
  }
  if (homeworkViews.includes(view)) {
    const classTests = view === 'class-tests' || view === 'add-class-test'
    return <Homework key={view} path={path} classTests={classTests} initiallyAdding={view.startsWith('add-')}
      onCloseAdd={() => onView(classTests ? 'class-tests' : 'homework')}
      onChanged={dashboard.retry} onBack={() => onView('more')} backToLabel="Back to More" />
  }
  if (view === 'monthly-collection') return <MonthlyCollection path={path} />
  if (view === 'upcoming-classes') return <Resource resource={dashboard}>
    <UpcomingClasses slots={dashboard.data?.upcomingClasses ?? []} subject={subject} />
  </Resource>
  if (view === 'grades') {
    return <Classes workspacePath={path} onSaved={(grades) => onView(grades.length ? 'create' : 'classes')} />
  }
  if (view === 'class-types' || view === 'add-class-type') {
    return <ClassTypes workspacePath={path} subject={subject} adding={view === 'add-class-type'}
      onCloseForm={() => onView('class-types')} />
  }
  if (view === 'subject') return <SubjectSettings path={path} subject={subject} onCancel={() => onView('more')} onSaved={() => {
    onWorkspaceChanged()
    onView('more')
  }} />

  if (view === 'students' || view === 'pending-fees' || view === 'student-profile') {
    const pending = studentListView === 'pending-fees'
    return <Students key={`${studentListView}:${studentBatchId}`} path={path} initialBatchId={studentBatchId} page={pending ? pendingFeesPage : studentPage}
      setPage={pending ? setPendingFeesPage : setStudentPage} initialFeeStatus={pending ? 'pending' : ''}
      onAdd={() => onView('add-student')}
      onChange={dashboard.retry} actionsContainer={studentActions} profileView={view === 'student-profile'}
      onProfile={() => onView('student-profile')} onBack={() => onView(studentListView)} />
  }

  if (view === 'classes' || view === 'active-batches') {
    return <BatchList dashboard={dashboard} subject={subject} onCreate={() => onView('create')} page={page} setPage={setPage} layout={batchLayout} setLayout={setBatchLayout}
      category={category} onCategory={(next) => { setCategory(next); setPage(1) }}
      onAction={(batch) => {
        const kind = batchCategory(batch)
        if (kind === 'regular') {
          setStudentPage(1)
          onView('students', batch._id)
        } else {
          setSelectedBatch(batch)
          onView(kind === 'special' ? 'edit-class' : 'class-details')
        }
      }}
      onOpen={(batch) => {
        setSelectedBatch(batch)
        onView('class-details')
      }} />
  }

  if ((view === 'class-details' || view === 'room-settings') && selectedBatch) {
    const batch = dashboard.data?.batches?.items.find(({ _id }) => _id === selectedBatch._id) ?? selectedBatch
    if (view === 'room-settings' && batchCategory(batch) === 'private') {
      return <PrivateRoomInvitation view="settings" path={`${path}/batches/${batch._id}/invitation`}
        onChanged={({ status, enrollmentStatus }) => {
          setSelectedBatch({ ...batch, status, privateRoom: { ...batch.privateRoom, enrollmentStatus } })
          dashboard.retry()
        }} />
    }
    return <BatchDetails batch={batch} workspacePath={path} updateStatus={updateStatus} saving={saving}
      onChanged={dashboard.retry} onSettings={() => onView('room-settings')}
      onEdit={() => {
        setSelectedBatch(batch)
        onView('edit-class')
      }} onDelete={deleteClass} subject={subject} showFees={organization.type !== 'SCHOOL' && batchCategory(batch) !== 'private'}
      onManageStudents={() => { setStudentPage(1); onView('students', batch._id) }} />
  }

  return <div className="space-y-3.5">
    <section className="student-greeting">
      <div>
        <h1 className="text-[clamp(1.25rem,5.5vw,1.75rem)] leading-tight font-bold tracking-tight wrap-anywhere">
          Welcome back,<br /> <span className="text-4xl font-extrabold">{teacherName}</span>
        </h1>
        <p className="mt-1 text-xs text-secondary wrap-anywhere">Manage your {subject} classes.</p>
      </div>
      <div className="student-greeting-art" aria-hidden="true">
        <img src={studyingArt} alt="" className="student-greeting-illustration" />
      </div>
    </section>
    <Resource resource={dashboard}>
      {dashboard.data?.upcomingSpecial && <SpecialClass slot={dashboard.data.upcomingSpecial} />}
      <Stats data={dashboard.data} onOpen={openStat} />
      <UpcomingClasses slots={dashboard.data?.upcomingClasses ?? []} onClasses={() => onView('upcoming-classes')} subject={subject} />
    </Resource>
  </div>
}

function TeacherMenuTile({ label, Icon, tone, onClick, to }) {
  const className = `student-more-tile student-tone-${tone}`
  const content = <>
    <div className="student-more-visual" aria-hidden="true">
      <Icon className="student-more-art" strokeWidth={1.5} />
      <span className="student-more-icon"><Icon size={24} /></span>
    </div>
    <span className="student-more-label">
      <span className="min-w-0 wrap-anywhere">{label}</span>
      <ChevronRight size={16} className="shrink-0" aria-hidden="true" />
    </span>
  </>
  return to ? <Link className={className} to={to}>{content}</Link>
    : <button type="button" className={className} onClick={onClick}>{content}</button>
}

function TeacherMore({ organization, onView }) {
  return <nav aria-labelledby="more-title" className="grid grid-cols-2 gap-3 pt-2">
    {organization && moreItems.map(({ view, ...item }) => <TeacherMenuTile key={view} {...item} onClick={() => onView(view)} />)}
    <TeacherMenuTile label="Change password" Icon={Settings} tone="blue" to="/change-password" />
  </nav>
}

function DashboardSheet({ panel, onClose, organization, onAction }) {
  const dialog = useRef(null)
  const isQuickActions = panel === 'actions'
  useEffect(() => {
    const element = dialog.current
    function open() {
      if (!element.open) element.showModal()
    }
    if (isQuickActions && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const timer = window.setTimeout(open, quickActionsDelay)
      return () => window.clearTimeout(timer)
    }
    open()
  }, [isQuickActions])

  function closeOnBackdrop(event) {
    if (event.target !== event.currentTarget) return
    const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      event.currentTarget.close()
    }
  }

  const title = { actions: 'Quick actions', details: 'Organization details' }[panel]
  return <dialog ref={dialog} onClose={onClose} onClick={isQuickActions ? closeOnBackdrop : undefined}
    aria-labelledby="org-sheet-title" className={isQuickActions ? 'org-sheet org-quick-sheet' : 'org-sheet'}>
    <header className="mb-3 flex items-center justify-between gap-2">
      <h2 id="org-sheet-title" className="text-lg font-bold">{title}</h2>
      <form method="dialog"><button type="submit" className="org-icon-button" aria-label="Close"><X size={20} /></button></form>
    </header>
    {panel === 'details' && <Rows values={[
      ['Organization', organization?.name], ['Organization code', organization?.organizationCode],
      ['Type', pretty(organization?.type)], ['Primary subject', organization?.primarySubject || 'English'],
      ['Mobile', organization?.mobile], ['Email', organization?.email],
    ]} />}
    {isQuickActions && <>
      {organization && <div className="grid grid-cols-2 gap-2">
        {quickActions.map(({ view, label, Icon }) => <Action key={view} quiet onClick={() => onAction(view)}>
          <Icon size={17} className="mr-2 shrink-0" aria-hidden="true" />
          <span className="min-w-0 wrap-anywhere">{label}</span>
        </Action>)}
      </div>}
    </>}
  </dialog>
}

function BottomNavigation({ view, panel, onView, onPanel }) {
  let activeTab = 0
  if (['classes', 'active-batches', 'upcoming-classes', 'class-types', 'add-class-type', 'grades', 'create', 'edit-class', 'class-details'].includes(view)) activeTab = 1
  if (['students', 'pending-fees', 'add-student', 'student-profile'].includes(view)) activeTab = 3
  if (['more', 'add-lesson-plan', 'monthly-collection', ...homeworkViews, ...moreItems.map((item) => item.view)].includes(view)) activeTab = 4

  return <nav className="org-bottom-nav portal-nav-slider" aria-label="Organization navigation" style={{ '--portal-tab-count': 5, '--portal-active-tab': activeTab }}>
    <PortalNavButton icon={House} label="Home" active={activeTab === 0} onClick={() => onView('home')} />
    <PortalNavButton icon={CalendarDays} label="Classes" active={activeTab === 1} onClick={() => onView('classes')} />
    <button type="button" className="org-nav-add" aria-label="Quick actions" aria-haspopup="dialog" aria-expanded={panel === 'actions'}
      onClick={() => onPanel(panel === 'actions' ? null : 'actions')}>
      <Plus size={30} strokeWidth={2.25} aria-hidden="true" />
    </button>
    <PortalNavButton icon={UsersRound} label="Students" active={activeTab === 3} onClick={() => onView('students')} />
    <PortalNavButton icon={LayoutGrid} label="More" active={activeTab === 4}
      onClick={() => onView('more')} />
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
    <summary ref={trigger} className="flex min-h-11 cursor-pointer list-none items-center gap-1 rounded-xl bg-primary px-3 text-sm font-semibold text-white shadow-sm hover:bg-violet-700">
      <Plus size={16} aria-hidden="true" /> Create <ChevronDown size={14} aria-hidden="true" />
    </summary>
    <div className="absolute top-full right-0 z-30 mt-1 w-40 rounded-xl border border-border bg-white p-1 shadow-lg">
      <button type="button" className="org-menu-action w-full text-left" onClick={() => choose('class-types')}>
        <Layers3 size={17} aria-hidden="true" /> Class types
      </button>
      <button type="button" className="org-menu-action w-full text-left" onClick={() => choose('grades')}>
        <BookOpen size={17} aria-hidden="true" /> Classes
      </button>
      <button type="button" className="org-menu-action w-full text-left" onClick={() => choose('create')}>
        <CalendarDays size={17} aria-hidden="true" /> Create room
      </button>
    </div>
  </details>
}

export default function OrganizationDashboard() {
  const workspaces = useResource('/organization/workspaces')
  const user = useSelector((state) => state.auth.user)
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('lms-teacher-theme') === 'dark'
    } catch {
      return false
    }
  })
  const classLocationKey = `lms-class-location:${user._id ?? user.id ?? user.email}`
  const [initialParams] = useState(() => restoredClassParams(classLocationKey))
  const [searchParams, setSearchParams] = useSearchParams(initialParams)
  const navigate = useNavigate()
  const location = useLocation()
  const urlView = searchParams.get('view')
  const dashboardView = dashboardViews.has(urlView) ? urlView : 'home'
  const [selected, setSelected] = useState(() => dashboardView === 'home' ? '' : searchParams.get('workspace') ?? '')
  const [viewOverride, setViewOverride] = useState(null)
  const view = viewOverride ?? dashboardView
  const [panel, setPanel] = useState(null)
  const [studentActions, setStudentActions] = useState(null)
  const organization = workspaces.data?.find(({ _id }) => _id === selected) ?? workspaces.data?.[0]
  useEffect(() => {
    try {
      if (classViews.has(dashboardView)) {
        const params = new URLSearchParams({ view: dashboardView })
        if (selected) params.set('workspace', selected)
        sessionStorage.setItem(classLocationKey, params.toString())
      } else {
        sessionStorage.removeItem(classLocationKey)
      }
    } catch {
      // Tab storage is optional.
    }
  }, [classLocationKey, dashboardView, selected])

  const accountName = user?.name?.trim()
  const teacherName = [
    accountName === organization?.name ? null : accountName,
    organization?.teacherContactName,
  ].map((value) => value?.trim()).find((value) => value && /^\p{L}/u.test(value))
  const initials = profileInitials(teacherName)
  const studentListView = dashboardView === 'pending-fees' ? 'pending-fees' : 'students'
  const classListView = dashboardView === 'active-batches' ? 'active-batches' : 'classes'
  const classesView = view === 'classes' || view === 'active-batches'
  const classTypesView = view === 'grades' || view === 'class-types' || view === 'add-class-type'
  const createClassView = view === 'create'
  const [classStep, setClassStep] = useState(1)
  const previousStep = createClassView && classStep > 1
  function changeClassStep(step) {
    setClassStep(step)
    window.scrollTo(0, 0)
  }
  const editClassView = view === 'edit-class'
  const classDetailsView = view === 'class-details'
  const roomSettingsView = view === 'room-settings'
  const hideFooter = view === 'profile' || view === 'add-student' || classTypesView || createClassView || editClassView || classDetailsView || roomSettingsView
  const classRoster = view === 'students' && Boolean(searchParams.get('studentBatch'))
  const studentPageTitles = { students: classRoster ? 'Enrolled students' : 'Students', 'pending-fees': 'Pending Fees', 'add-student': 'Add New Student', 'student-profile': 'Student Profile' }
  const reportBackView = ['student-doubts', 'feedback'].includes(view) ? 'more' : 'home'
  const reportTitle = { notifications: 'Notifications', more: 'More', 'upcoming-classes': 'Upcoming Classes', 'monthly-collection': 'Monthly Collection', 'student-doubts': 'Student Doubts', feedback: 'Feedback', profile: 'Profile' }[view]
  const backView = editClassView || roomSettingsView ? 'class-details' : view === 'add-class-type' ? 'class-types' : classListView
  const backLabel = editClassView || roomSettingsView ? 'Back to batch details' : view === 'add-class-type' ? 'Back to class types' : 'Back to classes'

  function toggleTheme() {
    const next = !darkMode
    setDarkMode(next)
    try {
      localStorage.setItem('lms-teacher-theme', next ? 'dark' : 'light')
    } catch {
      // The theme still works when browser storage is unavailable.
    }
  }

  function showView(next, batchId) {
    setClassStep(1)
    let routeView = 'home'
    if (dashboardViews.has(next)) routeView = next
    else if (next === 'add-homework') routeView = 'homework'
    else if (next === 'add-class-test') routeView = 'class-tests'
    else if (next === 'add-lesson-plan') routeView = 'lesson-plans'
    else if (next === 'add-student' || next === 'student-profile') routeView = studentListView
    else if (next === 'class-details' || next === 'edit-class' || next === 'room-settings') routeView = classListView

    setViewOverride(next === routeView ? null : next)
    const nextParams = new URLSearchParams(searchParams)
    if (routeView !== 'home') {
      nextParams.set('view', routeView)
      if (organization?._id) nextParams.set('workspace', organization._id)
    } else if (dashboardView !== 'home') {
      nextParams.delete('view')
      nextParams.delete('workspace')
    }
    if (batchId && next === 'students') nextParams.set('studentBatch', batchId)
    else if (!['add-student', 'student-profile'].includes(next) && !(next === 'students' && ['add-student', 'student-profile'].includes(view))) {
      nextParams.delete('studentBatch')
    }
    if (view === 'notifications' && next === 'home' && location.state?.fromTeacherHome) {
      navigate(-1)
    } else if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, next === 'notifications' ? { state: { fromTeacherHome: true } } : { replace: true })
    }
    window.scrollTo(0, 0)
  }

  return <div className={`org-app${view === 'home' ? ' org-home' : classesView || view === studentListView ? ' org-list-page' : ''}`} data-theme={darkMode ? 'dark' : 'light'}
    style={{ '--org-quick-duration': `${quickActionsDelay}ms` }}>
    {[...homeworkViews, 'lesson-plans', 'add-lesson-plan', 'learning'].includes(view) ? null : classesView ? <header className="org-top-bar org-page-bar org-classes-bar">
      <button type="button" onClick={() => showView('home')} className="org-icon-button org-back-button" aria-label="Back to home">
        <ArrowLeft size={23} aria-hidden="true" />
      </button>
      <h1 id="organization-batches" className="text-left text-base leading-tight font-bold min-[390px]:text-lg">
        {view === 'active-batches' ? 'Active Batches' : 'Classes & Batches'}
      </h1>
      {organization && <ClassCreateMenu onNavigate={showView} />}
    </header> : reportTitle ? <header className="org-top-bar org-page-bar">
      <button type="button" onClick={() => showView(reportBackView)} className="org-icon-button org-back-button"
        aria-label={reportBackView === 'more' ? 'Back to More' : 'Back to home'}>
        <ArrowLeft size={23} aria-hidden="true" />
      </button>
      <h1 id={view === 'profile' ? 'teacher-profile-title' : `${view}-title`} className="text-base font-bold min-[390px]:text-lg">{reportTitle}</h1>
    </header> : (classTypesView || createClassView || editClassView || classDetailsView || roomSettingsView) ? <header className="org-top-bar org-page-bar org-classes-bar">
      <button type="button" onClick={() => previousStep ? changeClassStep(classStep - 1) : showView(backView)}
        className="org-icon-button org-back-button" aria-label={previousStep ? 'Back to previous step' : backLabel}>
        <ArrowLeft size={23} aria-hidden="true" />
      </button>
      <h1 className="text-left text-base leading-tight font-bold min-[390px]:text-lg">
        {roomSettingsView ? 'Room Settings' : classDetailsView ? 'Batch Details' : view === 'grades' ? 'Classes' : createClassView ? 'Create Room' : editClassView ? 'Edit Class' : view === 'add-class-type' ? 'Add Class Type' : 'Class Types'}
      </h1>
      {organization && view === 'class-types' && <Action onClick={() => showView('add-class-type')}>Add class type</Action>}
    </header> : studentPageTitles[view] ? <header className="org-top-bar org-page-bar org-classes-bar">
      <button type="button" onClick={() => showView(classRoster ? 'classes' : view === studentListView ? 'home' : studentListView)}
        className="org-icon-button org-back-button" aria-label={classRoster ? 'Back to classes' : view === studentListView ? 'Back to home' : 'Back to students'}>
        <ArrowLeft size={23} aria-hidden="true" />
      </button>
      <h1 id={view === 'pending-fees' ? 'students-title' : `${view}-title`}
        className="text-left text-base leading-tight font-bold min-[390px]:text-lg">
        {studentPageTitles[view]}
      </h1>
      {view === studentListView && <div ref={setStudentActions} className="flex flex-wrap justify-end gap-2 max-[389px]:col-span-3" />}
    </header> : <header className="org-top-bar org-brand-bar">
      <button type="button" onClick={() => setPanel('details')} className="org-brand flex min-h-11 min-w-0 items-center gap-2.5 justify-self-start py-2 text-left" aria-label={organization ? `View details for ${organization.name}` : 'View organization details'}>
        {organization?.logo && <img key={organization.logo} src={organization.logo} alt="" referrerPolicy="no-referrer"
          onError={(event) => { event.currentTarget.hidden = true }}
          className="org-brand-logo size-9 shrink-0 rounded-full bg-white object-contain" />}
        <BookOpen size={29} strokeWidth={1.65} fill="#9b66e8" className="shrink-0 text-violet-800" aria-hidden="true" />
        <strong className="min-w-0 text-[clamp(1.125rem,4.8vw,1.5rem)] leading-tight tracking-tight wrap-anywhere">
          {organization?.name ?? 'Teacher dashboard'}
        </strong>
      </button>
      <button type="button" className="org-icon-button student-theme-toggle" aria-label="Dark mode" aria-pressed={darkMode}
        title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'} onClick={toggleTheme}>
        <Moon className="student-theme-moon" size={21} fill="currentColor" aria-hidden="true" />
        <Sun className="student-theme-sun" size={22} fill="currentColor" aria-hidden="true" />
      </button>
      <button type="button" onClick={() => showView('notifications')} aria-label="Notifications" className="org-icon-button"><Bell size={22} aria-hidden="true" /></button>
      <button type="button" aria-label="Open profile" className="org-icon-button" onClick={() => showView('profile')}>
        <span className="org-profile-avatar grid size-8.5 place-items-center rounded-full text-xs font-bold" aria-hidden="true">
          {initials || <CircleUserRound size={21} />}
        </span>
      </button>
    </header>}
    <main className={hideFooter ? 'org-main org-main-profile' : 'org-main'}>
      {view === 'profile' ? <TeacherProfile name={teacherName ?? 'Teacher'} initials={initials} organization={organization} email={user?.email} />
        : view === 'notifications' ? <section aria-labelledby="notifications-title" className="pt-2"><EmptyNotifications /></section>
        : <Resource resource={workspaces}>
        {workspaces.data?.length > 1 && <div className="mb-3">
          <Field id="workspace" label="Organization" options={recordsFor(workspaces.data)} value={organization._id}
            onChange={(event) => { setSelected(event.target.value); showView('home') }} />
        </div>}
        {view === 'more' ? <TeacherMore organization={organization} onView={showView} />
          : organization ? <Workspace key={organization._id} organization={organization} teacherName={teacherName ?? 'Teacher'} view={view} onView={showView}
          classStep={classStep} onClassStep={changeClassStep}
          onWorkspaceChanged={workspaces.retry} studentActions={studentActions} studentListView={studentListView} studentBatchId={searchParams.get('studentBatch') ?? ''} /> :
          <section className="org-class-list p-4">{!classesView && !classTypesView && !createClassView && <h1 className="text-lg font-bold">Organization dashboard</h1>}
            <p className="mt-2 text-sm text-secondary">No active organization is assigned to this account.</p></section>}
      </Resource>}
    </main>
    {!hideFooter && <BottomNavigation view={view} panel={panel} onView={showView} onPanel={setPanel} />}
    {panel && <DashboardSheet key={panel} panel={panel} onClose={() => setPanel(null)} organization={organization}
      onAction={(next) => { setPanel(null); showView(next) }} />}
  </div>
}
