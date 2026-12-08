import { ArrowLeft, ArrowRight, Bell, BookOpen, BookOpenText, CalendarDays, ChevronRight, CircleUserRound, ClipboardPenLine, Ellipsis, Trophy,
  Clock3, GraduationCap, House, Languages, Leaf, LogOut, Volume2, WalletCards } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Resource } from '../../components/admin/ui.jsx'
import CalendarTimeline from '../../components/common/CalendarTimeline.jsx'
import { testSchedule } from '../../components/common/classTest.js'
import LessonSummary, { LessonCompletionBadge, LessonDate } from '../../components/common/LessonSummary.jsx'
import LessonContent from '../../components/common/LessonContent.jsx'
import PortalNavButton from '../../components/common/PortalNavButton.jsx'
import { pretty } from '../../components/admin/options.js'
import { useResource } from '../../hooks/useResource.js'
import { signOut } from '../../services/api.js'
import StudentHomework from './StudentHomework.jsx'
import { categories } from './categories.js'
import { homeworkStatus, homeworkToday } from './homeworkStatus.js'
import './studentPortal.css'

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })
const feeMonth = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const hour = new Intl.DateTimeFormat('en-IN', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' })
const moreViews = [
  { view: 'scores', label: 'Exam Scores', icon: Trophy },
  { view: 'submissions', label: 'Submitted Homework', icon: ClipboardPenLine },
  { view: 'fees', label: 'Fees', icon: WalletCards },
  { view: 'profile', label: 'Profile', icon: CircleUserRound },
]
const studentViews = new Set(['classes', 'learn', 'homework', 'more', ...moreViews.map(({ view }) => view)])
const feeStatuses = {
  paid: { label: 'Paid', color: 'bg-emerald-100 text-emerald-800' },
  pending: { label: 'Pending', color: 'bg-amber-100 text-amber-900' },
  upcoming: { label: 'Upcoming', color: 'bg-blue-100 text-blue-800' },
}

function submittedExams(assignments = []) {
  return assignments.filter(({ type, submission }) => type === 'class-test' && submission?.result)
    .sort((a, b) => Date.parse(b.submission.createdAt) - Date.parse(a.submission.createdAt))
}

function formatTime(time) {
  const [hours, minutes] = time.split(':').map(Number)
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`
}

function classHours(slot) {
  return `${formatTime(slot.startTime)}${slot.endTime ? ` – ${formatTime(slot.endTime)}` : ''}`
}

function formatSlot(slot) {
  return `${pretty(slot.weekday)}, ${classHours(slot)}`
}

function Greeting({ student, subject }) {
  const hours = Number(hour.format())
  const daypart = hours < 12 ? 'morning' : hours < 17 ? 'afternoon' : 'evening'
  return <section className="student-greeting">
    <div>
      <h1 className="text-xl leading-tight font-bold tracking-tight wrap-anywhere min-[390px]:text-[1.5rem]">
        Good {daypart}, {student.name.split(' ')[0]}!
      </h1>
      <p className="mt-1 text-sm text-indigo-950 wrap-anywhere">Let’s work on {subject} today.</p>
    </div>
    <div className="student-greeting-art" aria-hidden="true">
      <Leaf className="student-leaf student-leaf-one" /><Leaf className="student-leaf student-leaf-two" />
      <span className="student-plant-pot" /><span className="student-art-book">{subject}</span>
    </div>
  </section>
}

function Upcoming({ slot, onOpen }) {
  const plan = slot.lessonPlan
  return <button type="button" aria-haspopup="dialog" onClick={onOpen} className="student-upcoming">
    <GraduationCap className="student-upcoming-art" fill="currentColor" aria-hidden="true" />
    <span className="student-upcoming-badge"><CalendarDays size={13} aria-hidden="true" /> Upcoming Class</span>
    <strong className="mt-2 block text-xl leading-tight tracking-tight wrap-anywhere min-[390px]:text-[1.45rem]">
      {plan?.title ?? 'Lesson plan pending'}
    </strong>
    {plan && <span className="mt-2 block space-y-1 text-xs wrap-anywhere min-[390px]:text-sm">
      <span className="block"><b>Chapter</b> {plan.chapter}</span>
      <span className="block"><b>Topic</b> {plan.topic}</span>
    </span>}
    <span className="mt-2 block text-xs min-[390px]:text-sm"><LessonDate value={slot.date} /> · {formatSlot(slot)}</span>
    <span className="student-upcoming-arrow"><ChevronRight size={22} aria-hidden="true" /></span>
  </button>
}

function Explore({ groups, onOpen, subject }) {
  return <section aria-labelledby="student-explore-title">
    <div className="mb-1 flex items-center justify-between gap-2 px-0.5">
      <h2 id="student-explore-title" className="text-lg font-bold tracking-tight wrap-anywhere">Explore {subject}</h2>
      <button type="button" onClick={() => onOpen('')} className="inline-flex min-h-11 shrink-0 items-center gap-1 text-xs font-semibold text-blue-800">
        View All <ArrowRight size={14} aria-hidden="true" />
      </button>
    </div>
    <div className="grid grid-cols-3 gap-2">
      {groups.map((id) => {
        const { icon: Icon, title, tone } = categories[id]
        return <button type="button" key={id} onClick={() => onOpen(id)} className={`student-topic student-tone-${tone}`}>
          <Icon aria-hidden="true" size={26} /><span>{title}</span>
        </button>
      })}
    </div>
  </section>
}

function WordOfDay() {
  const resource = useResource('/student/word-of-the-day')
  const [speechError, setSpeechError] = useState('')
  const word = resource.data

  function readAloud() {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      setSpeechError('Read aloud is unavailable in this browser.')
      return
    }
    setSpeechError('')
    window.speechSynthesis.cancel()
    const speech = new SpeechSynthesisUtterance(word.word)
    speech.lang = 'en-GB'
    speech.rate = 0.85
    speech.onerror = ({ error }) => {
      if (error !== 'canceled' && error !== 'interrupted') setSpeechError('Read aloud is unavailable right now.')
    }
    window.speechSynthesis.speak(speech)
  }

  return <section aria-labelledby="student-daily-word" className="overflow-hidden rounded-3xl border border-emerald-100 bg-white shadow-sm">
    <div className="relative isolate overflow-hidden bg-linear-to-br from-emerald-50 via-teal-50 to-cyan-50 p-4 sm:p-5">
      <div aria-hidden="true" className="pointer-events-none absolute -z-10 inset-y-0 right-0 w-44 text-emerald-700 sm:w-52">
        <BookOpen strokeWidth={0.9} className="absolute -right-6 -bottom-9 size-37 -rotate-12 opacity-[.13]" />
        <Languages strokeWidth={1.1} className="absolute top-2 right-20 size-14 rotate-12 opacity-[.11]" />
      </div>
      <div className="space-y-3">
        <h2 id="student-daily-word" className="flex items-center gap-2 text-sm font-semibold text-emerald-950">
          <Leaf size={17} className="text-emerald-700" aria-hidden="true" /> Word of the Day
        </h2>
        {word ? <>
          <div className="flex items-center justify-between gap-3">
            <h3 className="min-w-0 text-3xl leading-tight font-bold tracking-tight text-emerald-950 wrap-anywhere">{word.word}</h3>
            <button type="button" onClick={readAloud} aria-label={`Pronounce ${word.word}`}
              className="grid size-11 shrink-0 place-items-center rounded-full bg-emerald-800 text-white shadow-sm transition-colors hover:bg-emerald-900">
              <Volume2 size={20} aria-hidden="true" />
            </button>
          </div>
          <p className="text-sm leading-relaxed text-slate-700 wrap-anywhere">{word.definition}</p>
          {speechError && <p role="status" className="text-xs text-secondary">{speechError}</p>}
        </> : resource.error ? <button type="button" onClick={resource.retry} className="min-h-11 text-sm font-semibold text-emerald-900 underline">
          Retry loading the daily word
        </button> : <p role="status" className="text-sm text-secondary">Loading today’s word…</p>}
      </div>
    </div>
    {word && <div className="space-y-3 p-4 sm:p-5">
      <dl className="grid grid-cols-2 gap-2.5 text-sm">
        {[['Bengali', 'bn', word.bengali], ['Hindi', 'hi', word.hindi]].map(([label, lang, meaning]) => (
          <div key={lang} className="min-w-0 rounded-2xl bg-slate-50 p-3">
            <dt className="text-xs font-semibold text-secondary">{label}</dt>
            <dd lang={lang} className="mt-1 leading-relaxed font-medium wrap-anywhere">{meaning}</dd>
          </div>
        ))}
        {[
          ['Synonyms', word.synonyms, 'bg-emerald-50 text-emerald-900'],
          ['Antonyms', word.antonyms, 'bg-violet-50 text-violet-900'],
        ].map(([label, words, color]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs font-semibold text-secondary">{label}</dt>
            <dd className="mt-1.5">
              {words.length ? <ul className="flex flex-wrap gap-1.5">
                {words.map((item) => <li key={item} className={`max-w-full rounded-full px-2.5 py-1 text-xs font-medium wrap-anywhere ${color}`}>{item}</li>)}
              </ul> : <span className="text-xs text-secondary">None listed</span>}
            </dd>
          </div>
        ))}
      </dl>
      {word.online && <p className="border-t border-border pt-2 text-xs text-secondary">
        Daily word from <a className="underline" href="https://www.merriam-webster.com/word-of-the-day" target="_blank" rel="noreferrer">Merriam-Webster</a>
      </p>}
    </div>}
  </section>
}

function useAvailableClassTests(assignments) {
  const [now, setNow] = useState(Date.now)
  const tests = (assignments ?? []).filter(({ type, submission }) => type === 'class-test' && !submission)
    .map((test) => {
      const start = Date.parse(test.startsAt)
      return { test, start, end: start + test.durationMinutes * 60_000, open: start <= now }
    })
    .filter(({ end }) => end > now).sort((a, b) => a.start - b.start)
  const nextChange = Math.min(...tests.map(({ start, end }) => now < start ? start : end))

  useEffect(() => {
    if (!Number.isFinite(nextChange)) return
    const refreshTime = () => setNow(Date.now())
    const timeout = window.setTimeout(refreshTime, Math.max(0, Math.min(nextChange - Date.now(), 2_147_483_647)))
    document.addEventListener('visibilitychange', refreshTime)
    return () => {
      window.clearTimeout(timeout)
      document.removeEventListener('visibilitychange', refreshTime)
    }
  }, [nextChange, now])

  return tests
}

function DashboardClassTests({ tests }) {
  if (!tests.length) return null

  return <section aria-labelledby="dashboard-class-tests" className="space-y-2">
    <h2 id="dashboard-class-tests" className="text-lg font-bold">Class Tests</h2>
    <ul className="space-y-2">
      {tests.map(({ test, open }) => (
        <li key={test._id} className="student-panel flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-light text-primary-dark">
            <ClipboardPenLine size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold wrap-anywhere">{test.title}</h3>
            {test.className && <p className="text-xs text-secondary wrap-anywhere">{test.className}</p>}
            <p className="mt-1 text-xs text-secondary">{testSchedule(test)}</p>
          </div>
          {open ? <Link to={`/student/class-tests/${test._id}`} aria-label={`Open test: ${test.title}`}
            className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-primary-dark px-3 text-xs font-semibold text-white">
            Open test
          </Link> : <span className="shrink-0 rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900">Scheduled</span>}
        </li>
      ))}
    </ul>
  </section>
}

function Home({ data, groups, onNavigate, onLearn, subject }) {
  const [showUpcoming, setShowUpcoming] = useState(false)
  const assignments = data.homework ?? []
  const today = homeworkToday()
  const homeworkCount = assignments.filter((assignment) => assignment.type !== 'class-test'
    && homeworkStatus(assignment, today) === 'Pending').length
  const tests = useAvailableClassTests(assignments)
  const openTests = tests.filter(({ open }) => open).length
  const upcomingTests = tests.length - openTests
  const [recentTest] = submittedExams(assignments)
  const score = recentTest?.submission.result
  return <div className="space-y-3">
    <Greeting student={data.student} subject={subject} />
    {data.upcoming && <Upcoming slot={data.upcoming} onOpen={() => setShowUpcoming(true)} />}
    {showUpcoming && data.upcoming &&
      <UpcomingClassDetails slot={data.upcoming} fromHome onClose={() => setShowUpcoming(false)} />}
    <div className="student-stats flex flex-wrap gap-2">
      <button type="button" onClick={() => onNavigate('homework', 'Pending')} className="student-quick-tile student-tone-pink">
        <ClipboardPenLine size={24} aria-hidden="true" />
        <span className="text-xs font-semibold">Homework</span>
        <strong className="text-sm text-pink-800">{homeworkCount} pending</strong>
      </button>
      <button type="button" disabled={!data.fees} onClick={() => onNavigate('fees')} className="student-quick-tile">
        <WalletCards size={24} aria-hidden="true" />
        <span className="text-xs font-semibold">Fees</span>
        <strong className="text-sm text-emerald-800">{data.fees?.pendingFees ? `${money.format(data.fees.pendingFees)} due`
          : data.fees ? 'Up to date' : 'No fees'}</strong>
      </button>
      {recentTest ? <Link to={`/student/class-tests/${recentTest._id}`} className="student-quick-tile student-tone-purple">
        <Trophy size={24} aria-hidden="true" />
        <span className="text-xs font-semibold">Recent Exam Score</span>
        <strong className="text-sm text-violet-900">{score.score} / {score.total}</strong>
        {score.pendingGrading > 0 && <span className="text-xs text-secondary">Awaiting written marks</span>}
      </Link> : <div className="student-quick-tile student-tone-purple">
        <Trophy size={24} aria-hidden="true" />
        <span className="text-xs font-semibold">Recent Exam Score</span>
        <span className="text-xs text-secondary">No exams taken yet</span>
      </div>}
      <div className="student-quick-tile student-tone-blue">
        <CalendarDays size={24} aria-hidden="true" />
        <span className="text-xs font-semibold">Upcoming Exams</span>
        <strong className="text-sm text-blue-900">{upcomingTests} scheduled</strong>
        {openTests > 0 && <span className="text-xs font-semibold text-blue-800">{openTests} open now</span>}
      </div>
    </div>
    <WordOfDay />
    <DashboardClassTests tests={tests} />
    {groups.length > 0 && <Explore groups={groups} onOpen={onLearn} subject={subject} />}
  </div>
}

function StudentLesson({ plan }) {
  return <>
    <LessonSummary plan={plan} />
    <LessonContent plan={plan} materialEndpoint={`/student/lesson-plans/${plan._id}/materials`}
      practicePath={`/student/practice/${plan._id}?from=learn`} />
  </>
}

function LearningView({ resources, lessons, category, subject }) {
  const visible = category ? resources.filter((item) => item.category === category) : resources
  return <section className="space-y-2">
    <h1 className="student-page-title wrap-anywhere">{categories[category]?.title ?? `Explore ${subject}`}</h1>
    {visible.map((item) => <article key={item._id} className="student-panel">
      <p className="text-xs font-semibold text-blue-800">{categories[item.category]?.title}</p>
      <h2 className="mt-1 font-bold wrap-anywhere">{item.title}</h2>
      <p className="mt-2 text-sm whitespace-pre-wrap wrap-anywhere">{item.content}</p>
    </article>)}
    {!category && lessons.length > 0 && <section className="space-y-2">
      <h2 className="px-1 text-base font-bold">Lesson materials</h2>
      {lessons.map(({ className, plan }) => <article key={plan._id} className="student-panel">
        <p className="mb-1.5 text-xs font-semibold text-blue-800 wrap-anywhere">{className}</p>
        <StudentLesson plan={plan} />
      </article>)}
    </section>}
  </section>
}

function UpcomingClassDetails({ slot, onClose, fromHome = false }) {
  const dialog = useRef(null)
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  const plan = slot.lessonPlan
  const title = plan?.title || slot.name
  function close() {
    dialog.current.close()
    onClose()
  }

  return <dialog ref={dialog} aria-labelledby="student-class-details-title" onClose={(event) => {
    if (event.target === event.currentTarget) onClose()
  }} className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-background text-heading">
    <div className="student-shell">
      <header className="student-top student-page-top sticky top-0 z-10">
        <button type="button" className="student-icon-button" aria-label={fromHome ? 'Back to dashboard' : 'Back to upcoming classes'} onClick={close}>
          <ArrowLeft size={23} aria-hidden="true" />
        </button>
        <h2 id="student-class-details-title" className="font-bold">Class details</h2>
      </header>
      <div className="space-y-4 px-3 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] min-[420px]:px-4">
        <section className="space-y-4 rounded-3xl border border-blue-100 bg-linear-to-br from-blue-50 via-white to-indigo-50 p-4 shadow-sm min-[420px]:p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-blue-100 text-blue-800">
              <GraduationCap size={23} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h3 className="text-xl leading-tight font-bold tracking-tight wrap-anywhere min-[420px]:text-2xl">{title}</h3>
              {plan?.completedAt && <div className="mt-2"><LessonCompletionBadge /></div>}
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <div className="min-w-0 rounded-xl border border-blue-100 bg-white/80 p-2.5">
              <dt className="flex items-center gap-1.5 text-xs font-semibold text-secondary">
                <CalendarDays size={15} className="text-blue-700" aria-hidden="true" /> Date
              </dt>
              <dd className="mt-1 leading-tight font-semibold"><LessonDate value={slot.date} /></dd>
            </div>
            <div className="min-w-0 rounded-xl border border-blue-100 bg-white/80 p-2.5">
              <dt className="flex items-center gap-1.5 text-xs font-semibold text-secondary">
                <Clock3 size={15} className="text-blue-700" aria-hidden="true" /> Time
              </dt>
              <dd className="mt-1 leading-tight font-semibold">{classHours(slot)}</dd>
            </div>
          </dl>
        </section>
        {plan ? <>
          <section className="student-panel space-y-3">
            <h3 className="flex items-center gap-2 font-bold">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-800">
                <BookOpenText size={18} aria-hidden="true" />
              </span>
              Lesson overview
            </h3>
            <dl className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-sm">
              <div className="min-w-0">
                <dt className="text-xs font-semibold text-secondary">Chapter</dt>
                <dd className="mt-1 font-medium wrap-anywhere">{plan.chapter}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-semibold text-secondary">Topic</dt>
                <dd className="mt-1 font-medium wrap-anywhere">{plan.topic}</dd>
              </div>
            </dl>
            <div className="space-y-1 border-t border-blue-100 pt-3">
              <h4 className="text-sm font-bold">Discussion</h4>
              <p className="text-sm leading-6 whitespace-pre-wrap wrap-anywhere">{plan.discussion}</p>
            </div>
          </section>
          <LessonContent plan={plan} materialEndpoint={`/student/lesson-plans/${plan._id}/materials`}
            practicePath={`/student/practice/${plan._id}?from=${fromHome ? 'home' : 'classes'}`} inline />
        </> : <p className="student-panel text-sm text-secondary">No lesson plan has been added for this class yet.</p>}
      </div>
    </div>
  </dialog>
}

function ClassesView({ slots }) {
  const [selected, setSelected] = useState(null)
  return <section aria-labelledby="student-classes-title">
    {slots.length ? <CalendarTimeline items={slots} label="Upcoming classes by date"
      getKey={(slot) => `${slot.batchId}-${slot.date}-${slot.startTime}`}
      renderItem={(slot) => <button type="button" aria-haspopup="dialog" onClick={() => setSelected(slot)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-3 text-left hover:bg-primary-light/30 focus-visible:-outline-offset-2">
        <span className="min-w-0">
          <span className="block font-bold wrap-anywhere">{slot.lessonPlan?.title || slot.name}</span>
          <span className="mt-1 block text-xs font-medium text-secondary">{classHours(slot)}</span>
        </span>
        <ChevronRight size={20} className="shrink-0 text-primary" aria-hidden="true" />
      </button>} /> : <p className="student-panel text-sm text-secondary">No upcoming classes scheduled.</p>}
    {selected && <UpcomingClassDetails slot={selected} onClose={() => setSelected(null)} />}
  </section>
}

function FeesView({ fees }) {
  if (!fees) return <p className="student-panel text-sm text-secondary">No monthly fees are recorded.</p>

  return <section aria-labelledby="student-fees-title" className="space-y-3">
    <div className="student-panel">
      <p className="text-sm font-semibold">Pending fees</p>
      <p className="mt-1 text-xl font-bold text-blue-800">{money.format(fees.pendingFees)}</p>
      {fees.nextDueDate && <p className="mt-2 text-sm text-secondary">
        {fees.pendingFees ? 'Oldest due date' : 'Next due date'} {date.format(new Date(`${fees.nextDueDate}T00:00:00Z`))}
      </p>}
    </div>
    <div className="student-panel space-y-2">
      <h2 className="font-bold">Monthly fee status</h2>
      {fees.history?.length ? <div className="overflow-x-auto">
        <table className="w-full text-left text-sm" aria-label="Monthly fee status">
          <thead className="border-b border-border text-xs text-secondary">
            <tr>
              <th scope="col" className="py-2 pr-2">Month</th>
              <th scope="col" className="py-2 pr-2 text-right">Amount</th>
              <th scope="col" className="py-2 pl-2 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {fees.history.map(({ billingMonth, amount, status, enrollmentId, className }) => <tr key={`${enrollmentId}-${billingMonth}`}>
              <th scope="row" className="py-2 pr-2 font-semibold">
                {feeMonth.format(new Date(`${billingMonth}-01T00:00:00Z`))}
                {className && <span className="block text-xs font-normal text-secondary wrap-anywhere">{className}</span>}
              </th>
              <td className="py-2 pr-2 text-right tabular-nums">{money.format(amount)}</td>
              <td className="py-2 pl-2 text-right">
                <span className={`inline-block rounded-full px-2 py-1 text-xs font-semibold ${feeStatuses[status].color}`}>
                  {feeStatuses[status].label}
                </span>
              </td>
            </tr>)}
          </tbody>
        </table>
      </div> : <p className="text-sm text-secondary">No monthly fee entries yet.</p>}
    </div>
  </section>
}

function StudentMore({ onNavigate }) {
  return <nav aria-label="More student options" className="space-y-2">
    {moreViews.map(({ view, label, icon: Icon }) => <button key={view} type="button" onClick={() => onNavigate(view)}
      className="student-panel flex min-h-14 w-full items-center gap-3 text-left font-semibold">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-light text-primary-dark">
        <Icon size={19} aria-hidden="true" />
      </span>
      <span className="flex-1">{label}</span>
      <ChevronRight size={18} className="text-secondary" aria-hidden="true" />
    </button>)}
  </nav>
}

function ExamScores({ assignments }) {
  const scores = submittedExams(assignments)
  return scores.length ? <ul aria-label="Submitted exam scores" className="space-y-2">
    {scores.map(({ _id, title, className, submission }) => <li key={_id}>
      <Link to={`/student/class-tests/${_id}?from=scores`} className="student-panel flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold wrap-anywhere">{title}</p>
          <p className="text-xs text-secondary wrap-anywhere">
            {className && `${className} · `}{date.format(new Date(submission.createdAt))}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="font-bold tabular-nums text-primary-dark">{submission.result.score} / {submission.result.total}</p>
          {submission.result.pendingGrading > 0 && <p className="text-xs text-secondary">Awaiting written marks</p>}
        </div>
      </Link>
    </li>)}
  </ul> : <p className="student-panel text-sm text-secondary">No exam scores yet.</p>
}

function studentInitials(name) {
  return name?.trim().split(/\s+/).slice(0, 2).map((part) => Array.from(part)[0]).join('').toUpperCase()
}

function Profile({ data }) {
  const name = data?.student.name
  const initials = studentInitials(name)
  const classNames = data?.student.classNames ?? data?.classes
    ?.filter(({ type }) => type !== 'GRAMMAR_SPECIAL').map(({ name }) => name) ?? []
  const classLabel = classNames.map((value) => /^\d+$/.test(value.trim()) ? `Class ${value.trim()}` : value).join(', ')

  return <section aria-labelledby="student-profile-title" className="space-y-4">
    {name && <div className="rounded-3xl border border-blue-100 bg-linear-to-br from-blue-50 via-white to-indigo-50 p-6 text-center shadow-sm">
      <div aria-hidden="true" className="mx-auto grid size-18 place-items-center rounded-full bg-blue-800 text-2xl font-bold text-white">
        {initials || <CircleUserRound size={32} />}
      </div>
      <h2 className="mt-3 text-xl font-bold wrap-anywhere">{name}</h2>
      <p className="mt-1 text-sm font-medium text-blue-900 wrap-anywhere">{classLabel || 'No active class'}</p>
    </div>}
    <div className="student-panel">
      <button type="button" className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left text-sm font-semibold text-red-700 hover:bg-red-50"
        onClick={() => signOut().catch((error) => toast.error(error.message))}>
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-red-100"><LogOut size={18} aria-hidden="true" /></span>
        Log out
      </button>
    </div>
  </section>
}

export default function StudentPortal() {
  const resource = useResource('/student/portal')
  const [searchParams, setSearchParams] = useSearchParams()
  const page = searchParams.get('view')
  const view = studentViews.has(page) ? page : 'home'
  const selection = searchParams.get('category')
  const category = (view === 'learn' && Object.hasOwn(categories, selection))
    || (view === 'homework' && selection === 'Pending') ? selection : ''
  const data = resource.data
  const subject = data?.organization.primarySubject || 'English'
  const lessonEntries = (data?.classes ?? []).flatMap(({ name, lessonPlans = [] }) =>
    lessonPlans.map((plan) => ({ className: name, plan })))
  const byLessonId = new Map(lessonEntries.map(({ plan }) => [plan._id, plan]))
  const upcomingSlots = (data?.upcomingClasses ?? (data?.upcoming ? [data.upcoming] : [])).map((slot) => ({
    ...slot, lessonPlan: byLessonId.get(slot.lessonPlanId) ?? slot.lessonPlan,
  }))
  const upcomingLessonIds = new Set(upcomingSlots.map(({ lessonPlan }) => lessonPlan?._id))
  const libraryLessons = lessonEntries.filter(({ plan }) => !upcomingLessonIds.has(plan._id))
  const groups = Object.keys(categories).filter((id) => id !== 'WORD_OF_DAY' && data?.resources.some((item) => item.category === id))
  const navigation = [
    ['home', 'Home', House, true],
    ['learn', 'Learn', BookOpenText, Boolean(data?.resources.length || libraryLessons.length)],
    ['classes', 'Classes', CalendarDays, Boolean(data?.classes.length)],
    ['homework', 'Homework', ClipboardPenLine, true],
    ['more', 'More', Ellipsis, true],
  ]

  function navigate(next, nextCategory = '') {
    const params = new URLSearchParams(searchParams)
    if (next === 'home') params.delete('view')
    else params.set('view', next)
    if (nextCategory) params.set('category', nextCategory)
    else params.delete('category')
    if (params.toString() !== searchParams.toString()) setSearchParams(params, { replace: true })
    window.scrollTo(0, 0)
  }

  const morePage = moreViews.find((item) => item.view === view)
  const pageTitle = morePage?.label ?? { classes: 'Upcoming Classes', more: 'More' }[view]
  const backView = morePage ? 'more' : 'home'
  return <div className="student-shell">
    {pageTitle ? <header className="student-top student-page-top">
      <button className="student-icon-button" type="button" aria-label={morePage ? 'Back to More' : 'Back to home'} onClick={() => navigate(backView)}>
        <ArrowLeft size={23} aria-hidden="true" />
      </button>
      <h1 id={`student-${view}-title`} className="font-bold">{pageTitle}</h1>
    </header> : <header className="student-top">
      <button className="student-brand py-2" type="button" onClick={() => navigate('home')}>
        <BookOpen size={29} className="shrink-0" fill="#43c0bf" color="#077978" aria-hidden="true" />
        <span className="min-w-0"><strong className="wrap-anywhere">{data?.organization.name || 'Lexora'}</strong><small>Student Portal</small></span>
      </button>
      <button className="student-icon-button" type="button" aria-label="Notifications" onClick={() => toast('No notifications to display.')}><Bell size={22} /></button>
    </header>}
    <main className="student-main">
      {view === 'profile' ? <Profile data={data} /> : view === 'homework'
        ? <StudentHomework key={category} resource={resource} initialFilter={category === 'Pending' ? 'Pending' : 'All'} />
        : view === 'submissions' ? <StudentHomework key="submissions" resource={resource} submittedOnly />
        : view === 'more' ? <StudentMore onNavigate={navigate} />
        : <Resource resource={resource}>
        {data && <>
          {view === 'home' && <Home data={data} groups={groups} subject={subject} onNavigate={navigate} onLearn={(id) => navigate('learn', id)} />}
          {view === 'learn' && <LearningView resources={data.resources} lessons={libraryLessons} category={category} subject={subject} />}
          {view === 'classes' && <ClassesView slots={upcomingSlots} />}
          {view === 'fees' && <FeesView fees={data.fees} />}
          {view === 'scores' && <ExamScores assignments={data.homework} />}
        </>}
      </Resource>}
    </main>
    <nav className="student-bottom" aria-label="Student navigation">
      {navigation.filter((item) => item[3]).map(([id, label, Icon]) => (
        <PortalNavButton key={id} icon={Icon} label={label} active={view === id || (id === 'more' && Boolean(morePage))} onClick={() => navigate(id)} />
      ))}
    </nav>
  </div>
}
