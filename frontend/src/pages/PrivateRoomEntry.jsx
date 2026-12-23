import { ArrowLeft, BookOpenText, CalendarDays, Check, ChevronRight, LockKeyhole } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import CalendarTimeline from '../components/common/CalendarTimeline.jsx'
import LessonContent from '../components/common/LessonContent.jsx'
import { LessonCompletionBadge, LessonDate } from '../components/common/LessonSummary.jsx'
import { Action, Panel, Resource } from '../components/admin/ui.jsx'
import { useResource } from '../hooks/useResource.js'
import { request } from '../services/api.js'
import graduationCapArt from './student/art/graduation-cap.png'
import './student/studentPortal.css'
import './privateRoomEntry.css'

const StudentPracticeExam = lazy(() => import('./student/StudentPracticeExam.jsx'))

function RoomLogo({ logo }) {
  const [failedLogo, setFailedLogo] = useState(null)
  return logo && failedLogo !== logo
    ? <img src={logo} alt="" referrerPolicy="no-referrer" onError={() => setFailedLogo(logo)}
        className="size-12 shrink-0 rounded-full bg-white object-cover ring-1 ring-slate-200" />
    : <LockKeyhole className="shrink-0 text-amber-700" aria-hidden="true" />
}

function RoomHeader({ room, verified = false, onBack }) {
  const { name, logo } = room?.organization ?? {}
  return <header className="room-header">
    {onBack && <button type="button" className="student-icon-button student-back-button" aria-label="Back to room lessons" onClick={onBack}>
      <ArrowLeft size={23} aria-hidden="true" />
    </button>}
    <RoomLogo logo={logo} />
    <p className="min-w-0 flex-1 text-lg leading-snug font-bold wrap-anywhere">{name ?? 'Private room'}</p>
    {verified && <span role="status" className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 py-1 pr-2.5 pl-1 text-xs font-bold text-emerald-900">
      <span className="room-verified-icon inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white ring-2 ring-white">
        <Check size={14} strokeWidth={3} aria-hidden="true" />
      </span>
      Verified
    </span>}
  </header>
}

function RoomBanner({ room }) {
  return <div className="student-summary-hero student-tone-blue min-h-28">
    <img src={graduationCapArt} alt="" className="student-classes-hero-art" />
    <span className="student-more-icon shrink-0"><BookOpenText size={24} aria-hidden="true" /></span>
    <div className="relative min-w-0 space-y-1 wrap-anywhere">
      <h1 id="guest-lessons-title" className="text-xl leading-snug font-bold">{room.roomName}</h1>
      {room.schoolName && <p className="text-sm text-blue-50">{room.schoolName}</p>}
    </div>
  </div>
}

function InvitationPasscode({ path, onVerified }) {
  const [passcode, setPasscode] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const boxes = useRef(null)
  const invalid = error?.status === 403

  async function changePasscode(event) {
    if (submitting) return
    const code = event.target.value.replace(/[^0-9]/g, '')
    setPasscode(code)
    setError(null)
    if (code.length !== 4) return

    setSubmitting(true)
    try {
      const startedAt = Date.now()
      const { expiresInMs } = await request(`${path}/verify`, { method: 'post', data: { passcode: code } })
      onVerified(startedAt + expiresInMs)
    } catch (error) {
      setError(error)
      if (error.status === 403 && window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
        boxes.current?.animate([0, -7, 7, -5, 5, 0].map((x) => ({
          transform: `translateX(${x}px)`,
        })), { duration: 300, easing: 'ease-out' })
      }
    } finally {
      setSubmitting(false)
    }
  }

  return <div className="space-y-3" aria-busy={submitting}>
    <div className="space-y-2">
      <label htmlFor="invitation-passcode" className="block text-sm font-semibold">Room passcode</label>
      <p id="invitation-passcode-hint" className="text-sm text-secondary">Enter the 4-digit code shared by your teacher.</p>
      <div className="group relative pt-1">
        <input id="invitation-passcode" name="passcode" type="password" inputMode="numeric"
          autoComplete="off" pattern="[0-9]{4}" maxLength={4} required value={passcode} readOnly={submitting}
          onChange={changePasscode}
          aria-invalid={invalid}
          aria-describedby={error ? 'invitation-passcode-hint invitation-passcode-error' : 'invitation-passcode-hint'}
          className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0" />
        <div ref={boxes} aria-hidden="true" className="grid grid-cols-4 gap-3">
          {Array.from({ length: 4 }, (_, index) => {
            const filled = index < passcode.length
            const active = !invalid && index === Math.min(passcode.length, 3)
            const colors = invalid ? 'border-red-600 bg-red-50 text-red-700'
              : filled ? 'border-primary bg-primary-light text-primary-dark' : 'border-border bg-background text-secondary'
            return <span key={index}
              className={`grid h-16 place-items-center rounded-2xl border-2 transition-colors ${colors} ${active ? 'group-focus-within:border-primary group-focus-within:ring-2 group-focus-within:ring-primary/25' : ''}`}>
              {filled ? <span className="size-3 rounded-full bg-current" />
                : <span className="h-0.5 w-3 rounded-full bg-current opacity-40" />}
            </span>
          })}
        </div>
      </div>
    </div>
    {error && <p id="invitation-passcode-error" role="alert" className="text-sm text-red-700">{error.message}</p>}
    <p role="status" className="text-sm text-secondary">{submitting && 'Verifying passcode…'}</p>
  </div>
}

function GuestLessonDetails({ plan, room, endpoint, onBack }) {
  return <div className="student-shell private-room student-class-details-shell">
    <RoomHeader room={room} onBack={onBack} />
    <main className="room-details grid grid-cols-1 items-start gap-3 px-3 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <section className="student-summary-hero student-tone-blue student-class-detail-hero min-h-36">
        <img src={graduationCapArt} alt="" className="student-classes-hero-art" />
        <div className="relative min-w-0 space-y-2">
          <h1 className="text-2xl leading-tight font-bold tracking-tight wrap-anywhere">{plan.title}</h1>
          <p className="text-sm font-medium text-blue-50 wrap-anywhere">Lesson details</p>
          {plan.completedAt && <LessonCompletionBadge />}
        </div>
      </section>
      <div className="min-w-0 space-y-3">
        <dl className="student-class-detail-stat text-xs">
          <dt>
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-blue-800 text-white"><CalendarDays size={15} aria-hidden="true" /></span>
            Date
          </dt>
          <dd className="mt-2 font-bold"><LessonDate value={plan.date} /></dd>
        </dl>
        <section className="student-panel student-lesson-overview space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-bold">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-blue-800 text-white"><BookOpenText size={17} aria-hidden="true" /></span>
            Lesson overview
          </h2>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            <div className="min-w-0 rounded-lg bg-sky-50 p-2">
              <dt className="text-sky-900">Chapter</dt>
              <dd className="mt-0.5 font-semibold wrap-anywhere">{plan.chapter}</dd>
            </div>
            <div className="min-w-0 rounded-lg bg-indigo-50 p-2">
              <dt className="text-indigo-900">Topic</dt>
              <dd className="mt-0.5 font-semibold wrap-anywhere">{plan.topic}</dd>
            </div>
          </dl>
          {plan.discussion && <p className="text-sm whitespace-pre-wrap wrap-anywhere">{plan.discussion}</p>}
        </section>
      </div>
      <div className="room-resources min-w-0 space-y-3 empty:hidden">
        <LessonContent plan={plan} materialEndpoint={`${endpoint}/${plan._id}/materials`}
          practicePath={`?practice=${plan._id}`} inline compact />
      </div>
    </main>
  </div>
}

function GuestLessons({ path, room, onExpired }) {
  const endpoint = `${path}/lessons`
  const lessons = useResource(endpoint)
  const [query] = useSearchParams()
  const [selected, setSelected] = useState(null)
  const listPosition = useRef(0)

  function openLesson(plan) {
    listPosition.current = window.scrollY
    setSelected(plan)
    window.scrollTo(0, 0)
  }

  function closeLesson() {
    setSelected(null)
    requestAnimationFrame(() => {
      window.scrollTo(0, listPosition.current)
      document.getElementById(`guest-lesson-${selected._id}`)?.focus({ preventScroll: true })
    })
  }

  if (selected?.practiceQuestionCount && query.get('practice') === selected._id) {
    return <Suspense fallback={<p role="status">Loading practice questions?</p>}>
      <StudentPracticeExam roomEndpoint={`${endpoint}/${selected._id}/practice`} />
    </Suspense>
  }
  if (selected) return <GuestLessonDetails plan={selected} room={room} endpoint={endpoint} onBack={closeLesson} />

  return <div className="student-shell private-room student-classes-shell">
    <RoomHeader room={room} verified />
    <main className="student-main student-main-without-footer">
      <section aria-labelledby="guest-lessons-title" className="student-classes">
        <RoomBanner room={room} />
        {lessons.error?.status === 401 ? <Panel className="space-y-3">
          <p role="alert" className="text-sm text-secondary">{lessons.error.message}</p>
          <Action onClick={onExpired}>Enter passcode</Action>
        </Panel> : <Resource resource={lessons}>
          {lessons.data?.length ? <div className="student-class-timeline">
            <CalendarTimeline items={lessons.data} label="Lessons by date" renderItem={(plan) => (
              <button id={`guest-lesson-${plan._id}`} type="button" className="student-class-card" onClick={() => openLesson(plan)}>
                <span className="min-w-0">
                  <span className="student-class-card-head">
                    <strong>{plan.title}</strong>
                    {plan.chapter && <span className="student-class-chapter">{plan.chapter}</span>}
                  </span>
                  {plan.topic && <span className="student-class-topic"><b>Topic</b> {plan.topic}</span>}
                  <span className="mt-1.5 flex flex-wrap items-center gap-1">
                    {plan.completedAt && <LessonCompletionBadge />}
                    {Boolean(plan.practiceQuestionCount) && <span className="student-class-chapter">Practice available</span>}
                    {Boolean(plan.materials?.length) && <span className="student-class-chapter">Materials attached</span>}
                  </span>
                </span>
                <span className="student-class-arrow"><ChevronRight size={18} aria-hidden="true" /></span>
              </button>
            )} />
          </div> : <div className="student-class-empty" role="status">No lessons have been added yet.</div>}
        </Resource>}
      </section>
    </main>
  </div>
}

function RoomInvitation({ path }) {
  const room = useResource(path)
  const [expiresAt, setExpiresAt] = useState(null)
  const [expired, setExpired] = useState(false)

  function endGuestAccess() {
    setExpiresAt(null)
    setExpired(true)
  }

  useEffect(() => {
    if (!expiresAt) return
    function checkExpiry() {
      if (Date.now() >= expiresAt) endGuestAccess()
    }

    const timer = window.setTimeout(endGuestAccess, Math.max(0, expiresAt - Date.now()))
    document.addEventListener('visibilitychange', checkExpiry)
    window.addEventListener('pageshow', checkExpiry)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', checkExpiry)
      window.removeEventListener('pageshow', checkExpiry)
    }
  }, [expiresAt])

  if (expiresAt && room.data) return <GuestLessons path={path} room={room.data} onExpired={endGuestAccess} />

  return <main className="grid min-h-dvh place-items-center bg-background p-4">
    <Panel className="w-full max-w-sm space-y-5 md:max-w-md md:space-y-6 md:p-8">
      {room.data && <div className="flex flex-col items-center gap-2 border-b border-border pb-4 text-center wrap-anywhere">
        <RoomLogo logo={room.data.organization?.logo} />
        <p className="text-sm font-semibold text-primary-dark">{room.data.organization?.name}</p>
        <h1 className="text-xl leading-tight font-bold md:text-2xl">{room.data.roomName}</h1>
        {room.data.schoolName && <p className="text-sm text-secondary">{room.data.schoolName}</p>}
      </div>}
      <Resource resource={room}>
        {expired && <p role="status" className="rounded-xl bg-primary-light p-3 text-sm text-primary-dark">
          Guest access ended. Enter the room passcode to join again.
        </p>}
        <InvitationPasscode path={path} onVerified={(deadline) => {
          setExpired(false)
          setExpiresAt(deadline)
        }} />
      </Resource>
    </Panel>
  </main>
}

export default function PrivateRoomEntry() {
  const { slug } = useParams()
  const path = `/room-invitations/${encodeURIComponent(slug)}`
  return <RoomInvitation key={path} path={path} />
}
