import ClassDateTile from '../../components/common/ClassDateTile.jsx'
import { useBillingMonthChange } from '../../hooks/useBillingMonthChange.js'
import { ArrowLeft, ArrowRight, Bell, BookOpen, BookOpenText, CalendarDays, Check, ChevronRight, CircleUserRound, ClipboardPenLine,
  Clock3, LifeBuoy, List, MessageCircle, MessageSquareText, Moon, Search, Star, Sun, Volume2, X } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useSelector } from 'react-redux'
import SupportPage from '../support/SupportPage.jsx'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Panel, Resource } from '../../components/admin/ui.jsx'
import CalendarTimeline from '../../components/common/CalendarTimeline.jsx'
import { testSchedule } from '../../components/common/classTest.js'
import LessonSummary, { LessonDate } from '../../components/common/LessonSummary.jsx'
import LessonContent from '../../components/common/LessonContent.jsx'
import LessonDoubts, { AskDoubt } from '../../components/common/LessonDoubts.jsx'
import { studyFeedbackStatuses } from '../../components/common/studyFeedback.js'
import { profileInitials } from '../../components/common/profileInitials.js'
import { pretty } from '../../components/admin/options.js'
import { useList, useResource } from '../../hooks/useResource.js'
import { clearCachedRequest, signOut } from '../../services/api.js'
import StudentHomework from './StudentHomework.jsx'
import StudentDictionary from './StudentDictionary.jsx'
import WeakAreas from './WeakAreas.jsx'
import { Target } from 'lucide-react'
import StudentNotifications from './StudentNotifications.jsx'
import { useStudentNotifications } from './StudentNotificationContext.js'
import { StudentDashboardSkeleton, StudentNameSkeleton, StudentNavigation, WordOfDaySkeleton } from './StudentPortalSkeleton.jsx'
import { categories } from './categories.js'
import { homeworkStatus, homeworkToday } from './homeworkStatus.js'
import graduationCapArt from './art/graduation-cap.png'
import studyingArt from './art/studying.png'
import './studentPortal.css'

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })
const feeMonth = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const hour = new Intl.DateTimeFormat('en-IN', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' })
const moreViews = [
  { view: 'scores', label: 'Exam Scores', icon: 'score', tone: 'purple' },
  { view: 'weak-areas', label: 'Weak Areas', icon: 'target', tone: 'orange' },
  { view: 'submissions', label: 'Submitted Homework', icon: 'homework', tone: 'pink' },
  { view: 'fees', label: 'Fees', icon: 'fees', tone: 'green' },
  { view: 'syllabus', label: 'Syllabus Completion', icon: 'exams', tone: 'blue' },
  { view: 'ask-doubt', label: 'Ask Doubt', icon: 'doubt', tone: 'purple' },
  { view: 'study-feedback', label: 'Study Feedback', icon: 'feedback', tone: 'green' },
  { view: 'support', label: 'Announcements & Support', icon: 'support', tone: 'blue' },
  { view: 'profile', label: 'Profile', icon: 'profile', tone: 'blue' },
]
const studentViews = new Set(['classes', 'class-details', 'learn', 'homework', 'dictionary', 'more', 'ask-doubt-form', 'notifications', ...moreViews.map(({ view }) => view)])
const doubtsPath = '/student/doubts'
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

function Greeting({ student, subject, hasUpcoming }) {
  const hours = Number(hour.format())
  const daypart = hours < 12 ? 'morning' : hours < 17 ? 'afternoon' : 'evening'
  return <section className="student-greeting" data-overlap-upcoming={hasUpcoming}>
    <div>
      <h1 className="text-[clamp(1.25rem,5.5vw,1.75rem)] leading-tight font-bold tracking-tight wrap-anywhere">
        Good {daypart},<br /> <span className="font-extrabold text-4xl">{student.name.split(' ')[0]}</span>!
      </h1>
      <p className="mt-1 text-xs text-slate-600 wrap-anywhere">Let’s work on {subject} today.</p>
    </div>
    <div className="student-greeting-art" aria-hidden="true">
      <img className="student-greeting-illustration" src={studyingArt} alt="" />
    </div>
  </section>
}

function ClassCompletionBadge({ plan }) {
  const completed = Boolean(plan?.completedAt)
  const Icon = completed ? Check : Clock3
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs leading-tight ${completed
    ? 'bg-emerald-600 font-bold text-white'
    : 'bg-slate-100 font-semibold text-slate-700'}`}>
    <Icon size={13} className="shrink-0" aria-hidden="true" />
    {completed ? 'Completed' : plan ? 'Not completed' : 'No lesson plan'}
  </span>
}

function Upcoming({ slot }) {
  const plan = slot.lessonPlan
  const params = new URLSearchParams({ view: 'class-details', slot: classSlotKey(slot) })
  return <Link to={`?${params}`} state={{ previousStudentView: 'home' }} className="student-upcoming" aria-labelledby="student-upcoming-label student-upcoming-title">
    <img className="student-upcoming-art" src={graduationCapArt} alt="" />
    <span id="student-upcoming-label" className="student-upcoming-badge"><CalendarDays size={13} aria-hidden="true" /> {slot.rescheduled ? 'Rescheduled Class' : 'Upcoming Class'}</span>
    <strong id="student-upcoming-title" className="mt-2 block text-xl leading-tight tracking-tight wrap-anywhere min-[390px]:text-[1.45rem]">
      {plan?.title ?? 'Lesson plan pending'}
    </strong>
    {plan && <p className="mt-1 text-xs wrap-anywhere">{plan.chapter} · Topic: {plan.topic}</p>}
    <div className="mt-1 flex items-center justify-between gap-2">
      <p className="flex items-center gap-1.5 text-xs wrap-anywhere">
        <CalendarDays size={14} className="shrink-0 text-blue-200" aria-hidden="true" />
        <span><LessonDate value={slot.date} /> · {formatSlot(slot)}</span>
      </p>
      <span className="student-upcoming-view">
        <span>View <ArrowRight size={14} aria-hidden="true" /></span>
      </span>
    </div>
  </Link>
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
  const [speaking, setSpeaking] = useState(false)
  const activeSpeech = useRef(null)
  const preferredVoice = useRef(null)
  const audioRef = useRef(null)
  const word = resource.data
  const audioSource = word && (word.audio ?? `${import.meta.env.BASE_URL}pronunciation/${encodeURIComponent(word.word)}.mp3`)

  useEffect(() => {
    const synthesis = window.speechSynthesis
    function prepareVoice() {
      const voices = synthesis?.getVoices() ?? []
      preferredVoice.current = voices.find(({ lang, localService }) => localService && lang.toLowerCase() === 'en-gb')
        ?? voices.find(({ lang, localService }) => localService && /^en(?:[-_]|$)/i.test(lang))
        ?? null
    }
    prepareVoice()
    synthesis?.addEventListener('voiceschanged', prepareVoice)
    return () => {
      synthesis?.removeEventListener('voiceschanged', prepareVoice)
      const stop = activeSpeech.current
      activeSpeech.current = null
      stop?.()
    }
  }, [])

  function readAloud() {
    setSpeechError('')
    if (activeSpeech.current) {
      const stop = activeSpeech.current
      activeSpeech.current = null
      stop()
      setSpeaking(false)
      return
    }
    function finish(stop) {
      if (activeSpeech.current !== stop) return false
      activeSpeech.current = null
      setSpeaking(false)
      return true
    }
    function playRecording() {
      const audio = audioRef.current
      function stop() {
        audio.onended = null
        audio.onerror = null
        audio.pause()
      }
      function end() {
        if (!finish(stop)) return false
        stop()
        return true
      }
      function fail() {
        if (end()) setSpeechError('Pronunciation audio could not play. Tap to try again.')
      }
      activeSpeech.current = stop
      setSpeaking(true)
      audio.onended = end
      audio.onerror = fail
      try {
        audio.currentTime = 0
        audio.play().catch(fail)
      } catch {
        fail()
      }
    }
    const synthesis = window.speechSynthesis
    const voice = preferredVoice.current
    if (window.ReactNativeWebView || !synthesis || !window.SpeechSynthesisUtterance || !voice) {
      playRecording()
      return
    }
    const speech = new SpeechSynthesisUtterance(word.word)
    speech.voice = voice
    speech.lang = voice.lang
    speech.rate = 0.85
    const stop = () => synthesis.cancel()
    speech.onend = () => finish(stop)
    speech.onerror = ({ error }) => {
      if (finish(stop) && error !== 'canceled' && error !== 'interrupted') playRecording()
    }
    activeSpeech.current = stop
    setSpeaking(true)
    try {
      synthesis.speak(speech)
    } catch {
      if (finish(stop)) playRecording()
    }
  }

  if (resource.loading) return <WordOfDaySkeleton />

  return <section aria-labelledby="student-daily-word" className="overflow-hidden rounded-3xl border border-indigo-100 bg-white shadow-sm">
    <div className="relative isolate overflow-hidden bg-linear-to-br from-[#171947] to-[#353287] p-4 text-white">
      <svg aria-hidden="true" focusable="false" viewBox="0 0 244 148"
        className="pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-[69%] max-w-65"
        preserveAspectRatio="xMaxYMin meet"
        fontFamily="Georgia, 'Noto Serif Devanagari', 'Noto Serif Bengali', serif" fontWeight="700">
        <g fill="none" stroke="#c7d2fe" strokeOpacity=".20" strokeLinecap="round">
          <path d="M8 112C64 130 109 64 155 50s61-12 85-30" />
          <path d="M8 118C64 136 109 70 155 56s61-12 85-30" />
          <path d="M8 124C64 142 109 76 155 62s61-12 85-30" />
          <path d="M8 130C64 148 109 82 155 68s61-12 85-30" />
          <path d="M8 136C64 154 109 88 155 74s61-12 85-30" />
        </g>
        <text x="211" y="34" transform="rotate(14 211 34)" fontSize="25" fill="#c4b5fd" fillOpacity=".66">A</text>
        <text x="146" y="71" transform="rotate(5 146 71)" fontSize="43" fill="#a5f3fc" fillOpacity=".48" lang="hi">अ</text>
        <text x="66" y="110" transform="rotate(-12 66 110)" fontSize="66" fill="#fbcfe8" fillOpacity=".36" lang="bn">অ</text>
        <g fill="#e0e7ff" opacity=".42">
          <path d="M191 51v-13l7-2v3l-5 1v11c0 2-2 3-4 3s-3-1-3-2c0-2 3-3 5-1Z" />
          <path d="M121 88v-15l8-3v3l-6 2v13c0 2-2 4-5 4-2 0-3-1-3-2 0-2 3-4 6-2Z" />
        </g>
      </svg>
      <div className="space-y-2">
        <h2 id="student-daily-word" className="flex items-center gap-2 text-xs font-semibold tracking-wide text-indigo-100">
          <BookOpenText size={16} aria-hidden="true" /> Word of the Day
        </h2>
        {word ? <>
          <audio ref={audioRef} src={audioSource} preload="auto" />
          <div className="flex items-center justify-between gap-3">
            <h3 className="min-w-0 font-serif text-3xl leading-tight font-bold tracking-tight wrap-anywhere">{word.word}</h3>
            <button type="button" onClick={readAloud} aria-label={speaking ? 'Stop pronunciation' : `Pronounce ${word.word}`}
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/15 text-white ring-1 ring-white/25 transition-colors hover:bg-white/25">
              {speaking ? <span className="student-word-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>
                : <Volume2 size={20} aria-hidden="true" />}
            </button>
          </div>
          <p className="max-w-prose text-sm leading-relaxed text-indigo-50 wrap-anywhere">{word.definition}</p>
          {speechError && <p role="status" className="text-xs text-indigo-100">{speechError}</p>}
        </> : <button type="button" onClick={resource.retry} className="min-h-11 text-sm font-semibold text-white underline">
          Retry loading the daily word
        </button>}
      </div>
    </div>
    {word && <div className="space-y-3 p-4">
      <dl className="grid grid-cols-2 gap-2">
        {[['Bengali', 'bn', word.bengali], ['Hindi', 'hi', word.hindi]].map(([label, lang, meaning]) => (
          <div key={lang} className="min-w-0 rounded-xl bg-indigo-50/80 px-3 py-2">
            <dt className="text-xs font-semibold text-indigo-800">{label}</dt>
            <dd lang={lang} className="mt-1 text-sm leading-relaxed font-medium text-slate-900 wrap-anywhere">{meaning}</dd>
          </div>
        ))}
      </dl>
      <dl className="grid grid-cols-2 gap-2 border-t border-indigo-100 pt-3">
        {[
          ['Synonyms', word.synonyms, 'bg-emerald-800'],
          ['Antonyms', word.antonyms, 'bg-violet-800'],
        ].map(([label, words, color]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs font-semibold text-secondary">{label}</dt>
            <dd className="mt-1.5">
              {words.length ? <ul className="flex flex-wrap gap-1.5">
                {words.map((item) => <li key={item} className={`max-w-full rounded-full px-2.5 py-1 text-xs font-semibold text-white wrap-anywhere ${color}`}>{item}</li>)}
              </ul> : <span className="text-xs text-secondary">None listed</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>}
  </section>
}

function useAvailableClassTests(assignments) {
  const [now, setNow] = useState(Date.now)
  const tests = (assignments ?? []).filter(({ type, submission }) => type === 'class-test' && !submission)
    .map((test) => {
      const start = Date.parse(test.startsAt)
      // Tests stay open until the student attempts them; only a started attempt has an end time.
      const end = test.started ? test.endsAt ?? start + test.durationMinutes * 60_000 : Infinity
      return { test, start, end, open: start <= now }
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

function countdownUnits(start, now) {
  const seconds = Math.max(0, Math.ceil((start - now) / 1000))
  return {
    days: Math.floor(seconds / 86400),
    clock: [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
      .map(value => String(value).padStart(2, '0')),
  }
}

function TestCountdown({ start }) {
  const [{ clock: current, days, previous }, setTime] = useState(() => countdownUnits(start, Date.now()))
  useEffect(() => {
    const tick = () => {
      const next = countdownUnits(start, Date.now())
      setTime(last => ({ ...next, previous: last.clock }))
    }
    const interval = window.setInterval(tick, 1000)
    return () => window.clearInterval(interval)
  }, [start])

  return <div role="timer" aria-label="Time until test starts" className="text-center">
    <span className="sr-only">{days > 0 && `${days} ${days === 1 ? 'day' : 'days'} `}{current[0]} hours {current[1]} minutes {current[2]} seconds</span>
    <div className="test-clock" aria-hidden="true">
      {['Hrs', 'Min', 'Sec'].map((label, index) => (
        <div key={label} className="test-clock-unit">
          <div className="test-clock-card">
            {current[index]}
            {previous && previous[index] !== current[index] && (
              <span key={current[index]} className="test-clock-flip">
                <span className="clock-old-bottom">{previous[index]}</span>
                <span className="clock-old-top">{previous[index]}</span>
                <span className="clock-new-bottom">{current[index]}</span>
              </span>
            )}
          </div>
          <span className="mt-1 block text-[10px] font-semibold uppercase tracking-wide text-blue-100">{label}</span>
        </div>
      ))}
    </div>
    {days > 0 && <p aria-hidden="true" className="mt-1 text-xs font-semibold text-blue-50">
      Starts in {days} {days === 1 ? 'day' : 'days'}
    </p>}
  </div>
}

function FeaturedClassTest({ entry }) {
  const { test, start, open } = entry
  return <section className="student-upcoming" aria-labelledby="featured-test-status featured-test-title">
    <div className="flex items-center justify-between gap-2 pt-1 pb-2 sm:gap-4 sm:px-2">
      <div className="min-w-0">
        <span id="featured-test-status" className="student-upcoming-badge">
          <ClipboardPenLine size={13} aria-hidden="true" /> {open ? 'Test open now' : 'Test scheduled'}
        </span>
        <h2 id="featured-test-title" className="mt-2 text-xl leading-tight font-bold tracking-tight wrap-anywhere sm:text-2xl">
          {test.title}
        </h2>
        <p className="mt-2 flex items-center gap-1.5 text-xs leading-relaxed text-blue-50 sm:text-sm">
          <CalendarDays size={14} className="shrink-0" aria-hidden="true" />
          <time dateTime={test.startsAt}>{testSchedule(test, { showZone: false })}</time>
        </p>
      </div>
      <div className="shrink-0 text-center">
        {open ? <Link to={`/student/class-tests/${test._id}`} aria-label={`${test.started ? 'Continue' : 'Start now'}: ${test.title}`}
          className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-white px-3 text-xs font-bold text-indigo-800 shadow-sm hover:bg-indigo-50 sm:px-4 sm:text-sm">
          {test.started ? 'Continue' : 'Start now'} <ArrowRight size={15} aria-hidden="true" />
        </Link> : <TestCountdown key={test._id} start={start} />}
        {open && <p className="mt-1.5 text-[11px] font-semibold text-blue-50 sm:text-xs">
          {test.started ? `Finish by ${new Date(entry.end).toLocaleTimeString('en-IN', {
            hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata',
          })}` : `${test.durationMinutes} min · 1 attempt`}
        </p>}
      </div>
    </div>
  </section>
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
            {test.started ? 'Continue' : 'Open test'}
          </Link> : <span className="shrink-0 rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900">Scheduled</span>}
        </li>
      ))}
    </ul>
  </section>
}

const statIconPaths = {
  logout: 'M4 3h9a2 2 0 0 1 2 2v3h-2V5H4v14h9v-3h2v3a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm13 4 5 5-5 5-1.5-1.5 2.5-2.5H8v-2h10l-2.5-2.5L17 7Z',
  profile: 'M12 2a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM3 21a7 7 0 0 1 7-7h4a7 7 0 0 1 7 7v1H3v-1Z',
  homework: 'M9 2h6v2h3a2 2 0 0 1 2 2v3l-6 6-1 4 4-1 3-3v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h3V2Zm-2 8v2h6v-2H7Zm0 5v2h4v-2H7Zm8 2 .5-1.8L21 9.7l1.4 1.4-5.5 5.5-1.9.4Z',
  fees: 'M5 3h13a2 2 0 0 1 2 2v1H5a1 1 0 0 0 0 2h15a2 2 0 0 1 2 2v2h-5a3 3 0 0 0 0 6h5v1a2 2 0 0 1-2 2H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm12 11h5v2h-5a1 1 0 0 1 0-2Z',
  score: 'M6 2h12v2h4v3a5 5 0 0 1-5.5 5 6 6 0 0 1-3.5 2.9V18h2a2 2 0 0 1 2 2v2H7v-2a2 2 0 0 1 2-2h2v-3.1A6 6 0 0 1 7.5 12 5 5 0 0 1 2 7V4h4V2ZM4 6v1a3 3 0 0 0 2.5 3A6 6 0 0 1 6 7.5V6H4Zm14 0v1.5a6 6 0 0 1-.5 2.5A3 3 0 0 0 20 7V6h-2Z',
  exams: 'M7 2h2v3h6V2h2v3h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2V2ZM5 9v2h14V9H5Zm2 5v2h2v-2H7Zm4 0v2h2v-2h-2Zm4 0v2h2v-2h-2Zm-8 4v2h2v-2H7Zm4 0v2h2v-2h-2Z',
}

function StatIcon({ type, className = 'student-stat-icon' }) {
  if (type === 'target') return <Target className={className} aria-hidden="true" />
  if (type === 'doubt') return <MessageCircle className={className} aria-hidden="true" />
  if (type === 'feedback') return <MessageSquareText className={className} aria-hidden="true" />
  if (type === 'support') return <LifeBuoy className={className} aria-hidden="true" />
  return <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path fillRule="evenodd" d={statIconPaths[type]} />
  </svg>
}

function StudentBatchSection({ id, title, batches, slots, completed, today, special = false }) {
  const Icon = special ? Star : BookOpenText
  const tone = special ? 'bg-violet-600 text-white' : 'bg-blue-600 text-white'
  return <section aria-labelledby={id} className="space-y-2 pt-1">
    <h2 id={id} className="flex items-center gap-2 px-1 text-lg font-bold tracking-tight">
      {title}
      <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${tone}`}>{batches.length}</span>
    </h2>
    {batches.length ? <ul className="grid gap-2">
      {batches.map((batch) => {
        const next = slots.find(slot => slot.batchId === batch._id && !slot.lessonPlan?.completedAt)
        const latest = completed.find(slot => slot.batchId === batch._id)
        const target = latest ?? next
        const Card = target ? Link : 'div'
        const linkProps = target ? {
          to: '?' + new URLSearchParams({ view: 'class-details', slot: classSlotKey(target) }),
          state: { previousStudentView: 'home' },
        } : {}
        const remaining = (batch.schedule ?? []).filter(slot =>
          slot.weekday !== next?.weekday || slot.startTime !== next?.startTime)
        return <li key={batch._id}>
          <Card {...linkProps}
            className="student-panel group flex w-full items-center gap-3 text-left transition-shadow hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
            {next ? <ClassDateTile slot={next} special={special} whiteBackground={!special} /> : (
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}>
                <Icon size={21} aria-hidden="true" />
              </span>
            )}
            <span className="min-w-0 flex-1">
              {next && (special || next.date === today) && <span className="mb-1 flex flex-wrap items-center gap-1.5 text-xs font-semibold">
                {next.date === today && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-900">Today</span>}
                {special && <span className="inline-flex items-center gap-1 text-primary-dark">
                  <Clock3 size={14} aria-hidden="true" /> {classHours(next)}
                </span>}
              </span>}
              <strong className="block text-[15px] leading-snug wrap-anywhere sm:text-base">{batch.name}</strong>
              {special && <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-violet-600 px-2 py-0.5 text-xs font-semibold text-white">
                <Star size={12} aria-hidden="true" /> Special
              </span>}
              {target?.lessonPlan?.title && <span className="mt-1 block text-xs text-secondary wrap-anywhere">
                {latest && 'Last lesson: '}{target.lessonPlan.title}
              </span>}
              {remaining.map(slot => <span key={slot.weekday + slot.startTime} className="mt-1 block text-xs text-secondary">
                {formatSlot(slot)}
              </span>)}
              {!next && !remaining.length && <span className="mt-1 block text-xs text-secondary">Schedule to be announced</span>}
            </span>
            {target && <ChevronRight size={18} className="shrink-0 text-secondary motion-safe:transition-transform group-hover:translate-x-0.5" aria-hidden="true" />}
          </Card>
        </li>
      })}
    </ul> : <p className="student-panel text-sm text-secondary">{special ? 'No special programs yet.' : 'No regular batches yet.'}</p>}
  </section>
}

function SundayPracticeCard() {
  const [day, setDay] = useState(homeworkToday)
  useEffect(() => {
    const refresh = () => setDay(homeworkToday())
    const midnight = Date.parse(day + 'T00:00:00+05:30') + 86_400_000
    const timer = window.setTimeout(refresh, Math.max(0, midnight - Date.now()) + 100)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [day])
  const sunday = new Date(day).getUTCDay() === 0
  const summary = useResource(sunday ? '/student/sunday-practice?summary=1' : null)
  if (!sunday || !summary.data?.count) return null
  return <Link to="/student/sunday-practice"
    className="flex items-center gap-3 rounded-2xl bg-gradient-to-r from-indigo-800 to-violet-700 p-4 text-white shadow-sm">
    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15"><ClipboardPenLine size={22} aria-hidden="true" /></span>
    <span className="min-w-0 flex-1">
      <strong className="block">Sunday practice</strong>
      <span className="block text-xs leading-relaxed">{summary.data.count} questions · Unlimited attempts</span>
      <span className="block text-xs text-indigo-100">Open until midnight today</span>
    </span>
    <span className="flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-sm font-bold text-indigo-800">
      Start <ArrowRight size={15} aria-hidden="true" />
    </span>
  </Link>
}

function Home({ data, upcomingSlots, groups, onNavigate, onLearn, subject }) {
  const completed = [...(data.completedClasses ?? [])].sort((a, b) =>
    b.date.localeCompare(a.date) || b.startTime.localeCompare(a.startTime))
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
    <Greeting student={data.student} subject={subject} hasUpcoming={Boolean(tests.length || data.upcoming)} />
    {openTests > 1 && <button type="button" onClick={() => document.getElementById('dashboard-class-tests')?.scrollIntoView({ behavior: 'smooth' })}
      className="flex w-full items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-left text-amber-900 shadow-sm hover:bg-amber-100">
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-amber-200 text-sm font-bold">{openTests}</span>
      <span className="min-w-0 flex-1">
        <strong className="block text-sm">{openTests} class tests pending</strong>
        <span className="text-xs">You have not attempted these tests yet. Each test allows one attempt.</span>
      </span>
      <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
    </button>}
    {tests.length ? <FeaturedClassTest entry={tests[0]} /> : data.upcoming && <Upcoming slot={data.upcoming} />}
    <SundayPracticeCard />
    <div className="student-stats">
      <button type="button" onClick={() => onNavigate('homework', 'Pending')} className="student-quick-tile student-tone-pink">
        <StatIcon type="homework" />
        <span className="text-xs font-semibold">Homework</span>
        <strong>{homeworkCount} pending</strong>
      </button>
      <button type="button" disabled={!data.fees} onClick={() => onNavigate('fees')} className="student-quick-tile student-tone-green">
        <StatIcon type="fees" />
        <span className="text-xs font-semibold">Fees</span>
        <strong>{data.fees?.pendingFees ? `${money.format(data.fees.pendingFees)} due`
          : data.fees ? 'Up to date' : 'No fees'}</strong>
      </button>
      {recentTest ? <Link to={`/student/class-tests/${recentTest._id}`} className="student-quick-tile student-tone-purple">
        <StatIcon type="score" />
        <span className="text-xs font-semibold">Recent Exam Score</span>
        <strong>{score.score} / {score.total}</strong>
        {recentTest.submission.absent && <span>Absent</span>}
        {score.pendingGrading > 0 && <span>Awaiting written marks</span>}
      </Link> : <div className="student-quick-tile student-tone-purple">
        <StatIcon type="score" />
        <span className="text-xs font-semibold">Recent Exam Score</span>
        <span>No exams taken yet</span>
      </div>}
      <div className="student-quick-tile student-tone-blue">
        <StatIcon type="exams" />
        <span className="text-xs font-semibold">Upcoming Exams</span>
        <strong>{upcomingTests} scheduled</strong>
        {openTests > 0 && <span>{openTests} pending</span>}
      </div>
    </div>
    <StudentBatchSection slots={upcomingSlots} today={today} id="student-regular-batches" title="My Regular Batches"
      batches={data.classes.filter(({ batchType }) => batchType === 'regular')} completed={completed} />
    <StudentBatchSection slots={upcomingSlots} today={today} id="student-special-batches" title="Special Learning Programs" special
      batches={data.classes.filter(({ batchType }) => batchType === 'special')} completed={completed} />
    <WordOfDay />
    <DashboardClassTests tests={tests.slice(1)} />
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

function LearningView({ resources, lessons, category, subject, title }) {
  const visible = category ? resources.filter((item) => item.category === category) : resources
  return <section className="space-y-2">
    <h1 className="student-page-title wrap-anywhere">{title ?? categories[category]?.title ?? `Explore ${subject}`}</h1>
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

const weekdayLabel = new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'UTC' })

function UpcomingClassDialog({ slot, subject, onClose }) {
  const dialog = useRef(null)
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  return <dialog ref={dialog} aria-labelledby="student-class-details-title" onClose={(event) => {
    if (event.target === event.currentTarget) onClose()
  }} className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-background text-heading">
    <UpcomingClassDetails slot={slot} subject={subject} onBack={() => dialog.current.close()} />
  </dialog>
}

function UpcomingClassDetails({ slot, subject, onBack, fromHome = false }) {
  const plan = slot.lessonPlan
  const title = plan?.title || slot.name
  const discussionItems = plan?.discussion?.split(/[,\n]+/).map((item) => item.trim()).filter(Boolean) ?? []
  const classDate = new Date(`${slot.date}T00:00:00Z`)
  const daysUntil = (classDate - new Date(`${homeworkToday()}T00:00:00Z`)) / 86_400_000
  const status = plan?.completedAt ? 'Completed' : daysUntil < 0 ? 'Past class' : 'Scheduled'
  const classDuration = (Date.parse(`${slot.date}T${slot.endTime}:00Z`) - Date.parse(`${slot.date}T${slot.startTime}:00Z`)) / 60_000
  const durationLabel = classDuration % 60 === 0 ? `${classDuration / 60} hr` : `${classDuration} min`
  const Heading = fromHome ? 'h1' : 'h2'

  return <div className="student-shell student-class-details-shell">
      <header className="student-top student-page-top sticky top-0 z-10">
        <button type="button" className="student-icon-button student-back-button" aria-label={fromHome ? 'Back to dashboard' : 'Back to upcoming classes'} onClick={onBack}>
          <ArrowLeft size={23} aria-hidden="true" />
        </button>
        <Heading id="student-class-details-title" className="font-bold">Class details</Heading>
      </header>
      <div className="space-y-3 px-3 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <section className="space-y-3" aria-labelledby="student-class-lesson-title">
          <div className="student-summary-hero student-tone-blue student-class-detail-hero min-h-36">
            <img src={graduationCapArt} alt="" className="student-classes-hero-art" />
            <div className="relative min-w-0 space-y-2">
              <p className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-[#173e89] px-2.5 py-1 text-xs font-semibold text-white">
                <span className="size-1.5 rounded-full bg-blue-200" aria-hidden="true" /> {status}
              </p>
              <h3 id="student-class-lesson-title" className="text-2xl leading-tight font-bold tracking-tight wrap-anywhere">{title}</h3>
              <p className="text-sm font-medium text-blue-50 wrap-anywhere">{subject}</p>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="student-class-detail-stat">
              <dt>
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-blue-800 text-white"><CalendarDays size={15} aria-hidden="true" /></span>
                Date
              </dt>
              <dd className="mt-2 font-bold"><LessonDate value={slot.date} />
                <span className="mt-0.5 block font-medium text-secondary">{weekdayLabel.format(classDate)}</span>
              </dd>
            </div>
            <div className="student-class-detail-stat">
              <dt>
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-indigo-800 text-white"><Clock3 size={15} aria-hidden="true" /></span>
                Time
              </dt>
              <dd className="mt-2 leading-tight font-bold">
                <span>{classHours(slot)}</span>
                {classDuration > 0 && <span className="mt-0.5 block font-medium text-secondary">{durationLabel}</span>}
              </dd>
            </div>
          </dl>
          {status === 'Scheduled' && <p className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-200 ring-inset">
            <span className="size-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
            {daysUntil === 0 ? 'Starts today' : `Starts in ${daysUntil} ${daysUntil === 1 ? 'day' : 'days'}`}
          </p>}
        </section>
        {plan ? <>
          <details open className="student-panel student-lesson-overview group">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-bold [&::-webkit-details-marker]:hidden">
              <span className="grid size-8 shrink-0 place-items-center rounded-full bg-blue-800 text-white"><BookOpenText size={17} aria-hidden="true" /></span>
              Lesson overview <ChevronRight size={17} className="ml-auto text-slate-500 group-open:-rotate-90" aria-hidden="true" />
            </summary>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-xs">
              <div className="min-w-0 rounded-lg bg-sky-50 p-2">
                <dt className="flex items-center gap-1 text-sky-900"><BookOpen size={13} aria-hidden="true" /> Chapter</dt>
                <dd className="mt-0.5 font-semibold wrap-anywhere">{plan.chapter}</dd>
              </div>
              <div className="min-w-0 rounded-lg bg-violet-50 p-2">
                <dt className="flex items-center gap-1 text-violet-900"><List size={13} aria-hidden="true" /> Topic</dt>
                <dd className="mt-0.5 font-semibold wrap-anywhere">{plan.topic}</dd>
              </div>
            </dl>
            {discussionItems.length > 0 && <div className="mt-2 space-y-1">
              <h3 className="flex items-center gap-1.5 text-xs font-bold"><MessageCircle size={14} aria-hidden="true" /> Discussion</h3>
              <ul className="list-disc space-y-0.5 pl-5 text-xs leading-relaxed wrap-anywhere marker:text-blue-800">
                {discussionItems.map((item, index) => <li key={index}>{item}</li>)}
              </ul>
            </div>}
          </details>
          <div className="empty:hidden space-y-3">
            <LessonContent plan={plan} materialEndpoint={`/student/lesson-plans/${plan._id}/materials`}
              practicePath={`/student/practice/${plan._id}?from=${fromHome ? 'home' : 'classes'}`} inline compact />
          </div>
        </> : <p className="student-panel text-sm text-secondary">No lesson plan has been added for this class yet.</p>}
      </div>
    </div>
}

const classFilters = [
  { id: 'upcoming', label: 'All Upcoming', icon: CalendarDays },
  { id: 'starred', label: 'Starred', icon: Star },
  { id: 'completed', label: 'Completed', icon: Check },
  { id: 'monthly', label: 'Monthly View', icon: CalendarDays },
]

function classSlotKey(slot) {
  return `${slot.batchId}-${slot.date}-${slot.startTime}`
}

function ClassesView({ slots: scheduled, completed, query, subject }) {
  // Only list upcoming dates the teacher has published a lesson plan for.
  const slots = scheduled.filter(({ lessonPlan }) => lessonPlan)
  const [selected, setSelected] = useState(null)
  const [filter, setFilter] = useState('upcoming')
  const [month, setMonth] = useState(() => homeworkToday().slice(0, 7))
  const userId = useSelector((state) => state.auth.user?._id)
  const storageKey = `lms-starred-classes:${userId}`
  const [starred] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey))
      return new Set(Array.isArray(stored) ? stored : [])
    } catch {
      return new Set()
    }
  })

  const history = [...new Map([...slots, ...completed].map((slot) => [classSlotKey(slot), slot])).values()]
  const filterItems = {
    upcoming: slots,
    starred: history.filter((slot) => starred.has(classSlotKey(slot))),
    completed,
    monthly: history.filter((slot) => slot.date.startsWith(`${month}-`)),
  }
  const search = query.trim().toLowerCase()
  const items = filterItems[filter].filter(({ name, lessonPlan: plan }) =>
    !search || [name, plan?.title, plan?.topic, plan?.chapter].some((value) => value?.toLowerCase().includes(search)))
  const emptyMessages = {
    upcoming: 'No upcoming lesson plans published yet.', starred: 'No starred classes.',
    completed: 'No completed classes yet.', monthly: 'No classes available for this month.',
  }
  const EmptyIcon = search ? Search : classFilters.find(({ id }) => id === filter).icon
  return <section aria-labelledby="student-classes-title" className="student-classes">
    <div className="student-summary-hero student-tone-blue min-h-28">
      <img src={graduationCapArt} alt="" className="student-classes-hero-art" />
      <span className="student-more-icon shrink-0"><StatIcon type="exams" /></span>
      <div className="relative min-w-0">
        <h2 className="text-sm font-semibold text-blue-50">Scheduled classes</h2>
        <p className="text-3xl leading-tight font-bold tabular-nums">{slots.length}</p>
      </div>
    </div>
    <div className="student-status-filters" role="group" aria-label="Class filters"
      style={{ '--student-filter-index': classFilters.findIndex(({ id }) => id === filter), '--student-filter-count': classFilters.length }}>
      {classFilters.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={filter === id}
        onClick={() => setFilter(id)}>
        <Icon size={16} aria-hidden="true" /> {label}
      </button>)}
    </div>
    {filter === 'monthly' && <label className="student-class-month">
      Month <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
    </label>}
    {items.length ? <div className="student-class-timeline">
      <CalendarTimeline items={items} label="Classes by date" getKey={classSlotKey} renderItem={(slot) => {
        const plan = slot.lessonPlan
        const title = plan?.title || slot.name
        return <button type="button" className="student-class-card" aria-haspopup="dialog" onClick={() => setSelected(slot)}>
          <span className="min-w-0">
            <span className="student-class-card-head">
              <strong>{title}</strong>
              {plan?.chapter && <span className="student-class-chapter">{plan.chapter}</span>}
            </span>
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className="student-class-hours"><Clock3 size={14} aria-hidden="true" /> {classHours(slot)}</span>
              <ClassCompletionBadge plan={plan} />
              {slot.rescheduled && <span className="text-xs font-semibold text-amber-700">Rescheduled</span>}
            </span>
            {plan?.topic && <span className="student-class-topic"><b>Topic</b> {plan.topic}</span>}
            {Boolean(plan?.materials?.length || plan?.practiceQuestionCount) && <span className="mt-1.5 flex flex-wrap gap-1">
              {Boolean(plan.materials?.length) && <span className="student-class-chapter">Materials attached</span>}
              {Boolean(plan.practiceQuestionCount) && <span className="student-class-chapter">Practice available</span>}
            </span>}
          </span>
          <span className="student-class-arrow"><ChevronRight size={18} aria-hidden="true" /></span>
        </button>
      }} />
    </div> : <div className="student-class-empty" role="status">
      <div key={filter} className="student-class-empty-art" aria-hidden="true">
        <svg viewBox="0 0 88 64" fill="none">
          <circle cx="44" cy="32" r="26" fill="#efedff" />
          <circle cx="44" cy="32" r="31" stroke="#dcd7ff" stroke-dasharray="3 5" />
          <circle cx="10" cy="22" r="2" fill="#c4b8fa" />
          <circle cx="77" cy="45" r="3" fill="#d4c9ff" />
        </svg>
        <EmptyIcon className="student-class-empty-icon" size={26} />
      </div>
      <p>{search ? 'No classes match your search.' : emptyMessages[filter]}</p>
    </div>}
    {selected && <UpcomingClassDialog slot={selected} subject={subject} onClose={() => setSelected(null)} />}
  </section>
}

function FeesView({ fees }) {
  return <section aria-labelledby="student-fees-title" className="space-y-3 pt-2">
    <div className="student-summary-hero student-tone-green">
      <StatIcon type="fees" className="student-summary-art" />
      <span className="student-more-icon shrink-0"><StatIcon type="fees" /></span>
      <div className="relative min-w-0">
        <h2 className="text-sm font-semibold text-emerald-100">Pending fees</h2>
        {fees ? <>
          <p className="text-3xl leading-tight font-bold tabular-nums wrap-anywhere">{money.format(fees.pendingFees)}</p>
          {fees.nextDueDate && <p className="mt-1 flex items-center gap-1.5 text-xs text-emerald-50">
            <CalendarDays size={14} className="shrink-0" aria-hidden="true" />
            <span>{fees.pendingFees ? 'Oldest due date' : 'Next due date'} · {date.format(new Date(`${fees.nextDueDate}T00:00:00Z`))}</span>
          </p>}
        </> : <p className="mt-1 text-sm text-emerald-50">No monthly fees are recorded.</p>}
      </div>
    </div>
    {fees && <section aria-labelledby="student-monthly-fees" className="space-y-2.5">
      <h2 id="student-monthly-fees" className="px-1 text-sm font-bold">Monthly fee status</h2>
      {fees.history?.length ? <ul className="space-y-2.5">
        {fees.history.map(({ billingMonth, amount, status, enrollmentId, className }) => (
          <li key={`${enrollmentId}-${billingMonth}`}
            className="flex items-center gap-2.5 rounded-2xl border border-emerald-100 border-l-4 border-l-emerald-700 bg-white p-3 shadow-sm">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-emerald-800 text-white">
              <CalendarDays size={19} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              {className && <p className="text-xs text-secondary wrap-anywhere">{className}</p>}
              <h3 className="text-sm font-bold">{feeMonth.format(new Date(`${billingMonth}-01T00:00:00Z`))}</h3>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-sm font-bold text-emerald-950 tabular-nums">{money.format(amount)}</p>
              <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${feeStatuses[status].color}`}>
                {feeStatuses[status].label}
              </span>
            </div>
          </li>
        ))}
      </ul> : <p className="student-panel text-sm text-secondary">No monthly fee entries yet.</p>}
    </section>}
  </section>
}

function StudentMore({ onNavigate, unreadByView }) {
  return <nav aria-labelledby="student-more-title" className="grid grid-cols-2 gap-3 pt-2">
    {moreViews.map(({ view, label, icon, tone }) => {
      const unread = unreadByView[view] ?? 0
      return <button key={view} type="button" onClick={() => onNavigate(view)}
        aria-label={unread > 0 ? `${label}, ${unread} unread notifications` : undefined}
        className={`student-more-tile student-tone-${tone}`}>
        <div className="student-more-visual">
          <StatIcon type={icon} className="student-more-art" />
          <span className="student-more-icon">
            <StatIcon type={icon} />
          </span>
          {unread > 0 && <span aria-hidden="true"
            className="absolute top-0 right-0 rounded-full bg-red-700 px-1.5 py-0.5 text-xs font-bold text-white">{unread > 99 ? '99+' : unread}</span>}
        </div>
        <span className="student-more-label">
          <span className="min-w-0 wrap-anywhere">{label}</span>
          <ChevronRight size={16} className="shrink-0" aria-hidden="true" />
        </span>
      </button>
    })}
  </nav>
}

function SyllabusCompletion({ chapters = [] }) {
  if (!chapters.length) return <div className="student-panel mt-2 grid justify-items-center gap-2 py-6 text-center text-sm text-secondary">
    <span className="grid size-11 place-items-center rounded-xl bg-blue-100 text-blue-800">
      <BookOpenText size={23} aria-hidden="true" />
    </span>
    <p>No lesson plans have been added for your classes yet.</p>
  </div>

  const completedChapters = chapters.filter(({ total, completed }) => completed === total).length

  return <section aria-labelledby="student-syllabus-title" className="space-y-3 pt-2">
    <div className="student-summary-hero student-tone-blue min-h-28">
      <BookOpenText className="student-summary-art" strokeWidth={1.3} aria-hidden="true" />
      <span className="student-more-icon shrink-0"><BookOpenText size={24} aria-hidden="true" /></span>
      <div className="relative min-w-0 max-w-72 flex-1">
        <h2 className="text-sm font-semibold text-blue-50">Chapters completed</h2>
        <p className="mt-0.5 text-3xl leading-tight font-bold tabular-nums">
          {completedChapters} <span className="text-base font-semibold text-blue-50">of {chapters.length}</span>
        </p>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/25" aria-hidden="true">
          <div className="h-full rounded-full bg-white" style={{ width: `${completedChapters / chapters.length * 100}%` }} />
        </div>
      </div>
    </div>
    <div className="overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
      <table aria-label="Chapter completion" className="w-full text-left text-sm">
        <thead className="bg-blue-50 text-blue-900">
          <tr>
            <th scope="col" className="w-10 px-2.5 py-3 text-center text-xs">Sl.</th>
            <th scope="col" className="px-2 py-3 text-xs">Chapter name</th>
            <th scope="col" className="w-24 px-2 py-3 text-xs sm:w-36">Progress</th>
            <th scope="col" className="w-24 px-2 py-3 text-xs sm:w-40">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {chapters.map(({ chapter, total, completed }, index) => {
            const [status, color, bar, Icon] = completed === 0
              ? ['Not completed', 'bg-slate-100 font-semibold text-slate-700', '', null]
              : completed === total
                ? ['Completed', 'bg-emerald-600 font-bold text-white', 'bg-emerald-600', Check]
                : ['Progress', 'bg-amber-600 font-bold text-white', 'bg-amber-600', Clock3]
            return <tr key={chapter}>
              <td className="px-2.5 py-3 text-center text-xs font-semibold tabular-nums text-secondary">{index + 1}</td>
              <th scope="row" className="px-2 py-3 leading-snug font-semibold wrap-anywhere">
                {chapter}
              </th>
              <td className="px-2 py-3">
                <span className="mb-1 block text-xs tabular-nums text-secondary">{completed} of {total} lessons</span>
                <div role="progressbar" aria-label={`${chapter} progress`}
                  aria-valuemin={0} aria-valuemax={total} aria-valuenow={completed}
                  aria-valuetext={`${completed} of ${total} lessons completed`}
                  className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${bar}`} style={{ width: `${completed / total * 100}%` }} />
                </div>
              </td>
              <td className="px-2 py-3">
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs leading-tight ${color}`}>
                  {Icon && <Icon size={13} className="shrink-0" aria-hidden="true" />}
                  {status}
                </span>
              </td>
            </tr>
          })}
        </tbody>
      </table>
    </div>
  </section>
}

function ExamScores({ assignments }) {
  const scores = submittedExams(assignments)
  return <section aria-labelledby="student-scores-summary" className="space-y-3 pt-2">
    <div className="student-summary-hero student-tone-purple">
      <StatIcon type="score" className="student-summary-art" />
      <span className="student-more-icon"><StatIcon type="score" /></span>
      <div className="relative min-w-0">
        <h2 id="student-scores-summary" className="text-sm font-semibold text-violet-100">Exam Results</h2>
        <p className="text-3xl leading-tight font-bold tabular-nums">{scores.length}</p>
      </div>
    </div>
    {scores.length ? <ul aria-label="Exam scores" className="space-y-2.5">
      {scores.map(({ _id, title, submission }) => <li key={_id}>
        <Link to={`/student/class-tests/${_id}?from=scores`}
          className="block rounded-2xl border border-violet-100 border-l-4 border-l-violet-700 bg-white p-3 shadow-sm transition-colors hover:border-violet-300 hover:border-l-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-violet-800 text-white">
              <ClipboardPenLine size={19} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-bold wrap-anywhere">{title}</h3>
              <p className="mt-0.5 text-xs text-secondary wrap-anywhere">
                {submission.absent ? 'Absent · ' : ''}{date.format(new Date(submission.createdAt))}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <p className="rounded-lg bg-violet-50 px-2 py-1.5 text-sm font-bold whitespace-nowrap text-violet-900 tabular-nums"
                aria-label={`Score: ${submission.result.score} out of ${submission.result.total}`}>
                {submission.result.score} <span className="text-xs font-semibold text-violet-700">/ {submission.result.total}</span>
              </p>
              <ChevronRight size={16} className="text-violet-700" aria-hidden="true" />
            </div>
          </div>
          {submission.result.pendingGrading > 0 && <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900">
            <Clock3 size={13} aria-hidden="true" /> Awaiting written marks
          </p>}
        </Link>
      </li>)}
    </ul> : <div className="student-panel grid justify-items-center gap-2 py-6 text-center text-sm text-secondary">
      <span className="grid size-10 place-items-center rounded-xl bg-violet-50 text-violet-700"><StatIcon type="score" /></span>
      <p>No exam scores yet.</p>
    </div>}
  </section>
}

function StudyFeedback() {
  const resource = useResource('/student/study-feedback')
  const feedback = resource.data
  const status = studyFeedbackStatuses[feedback?.status]
  return <section aria-labelledby="student-study-feedback-title" className="pt-2">
    <Resource resource={resource}>
      <Panel className="space-y-3">
        {feedback ? <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {status && <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${status.color}`}>{status.label}</span>}
            <time dateTime={feedback.updatedAt} className="text-xs text-secondary">
              Updated {date.format(new Date(feedback.updatedAt))}
            </time>
          </div>
          {feedback.note && <p className="text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">{feedback.note}</p>}
        </> : <p className="text-sm text-secondary">Your teacher hasn’t added study feedback yet.</p>}
      </Panel>
    </Resource>
  </section>
}

function Profile({ resource }) {
  const logoutDialog = useRef(null)
  const [loggingOut, setLoggingOut] = useState(false)
  const { data } = resource
  const name = data?.student.name
  const initials = profileInitials(name)
  const classNames = data?.student.classNames ?? data?.classes
    ?.filter(({ type }) => type !== 'GRAMMAR_SPECIAL').map(({ name }) => name) ?? []
  const classes = [...new Set(classNames.map((value) => /^\d+$/.test(value.trim()) ? `Class ${value.trim()}` : value))]

  async function confirmLogout() {
    setLoggingOut(true)
    try {
      await signOut()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setLoggingOut(false)
    }
  }

  return <section aria-labelledby="student-profile-title" className="space-y-3 pt-2">
    <Resource resource={resource}>
      <div className="student-summary-hero student-tone-blue min-h-36">
        <StatIcon type="profile" className="student-summary-art" />
        <div aria-hidden="true" className="relative grid size-17 shrink-0 place-items-center rounded-full border border-white/35 bg-white/20 text-2xl font-bold">
          {initials || <CircleUserRound size={32} />}
        </div>
        <div className="relative min-w-0">
          <h2 className="text-2xl leading-tight font-bold wrap-anywhere">{name}</h2>
          <p className="mt-1 text-sm font-medium text-blue-50 wrap-anywhere">{data?.organization.name}</p>
        </div>
      </div>
      <dl className="flex min-h-14 items-center rounded-2xl border border-violet-100 border-l-4 border-l-violet-700 bg-white px-4 py-3 shadow-sm">
        <dt className="shrink-0 pr-4 text-sm font-bold text-violet-950">Class</dt>
        <dd className="min-w-0 border-l border-violet-200 pl-4">
          {classes.length ? <ul className="flex flex-wrap gap-1.5">
            {classes.map((label) => <li key={label} className="max-w-full rounded-full bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-900 wrap-anywhere">{label}</li>)}
          </ul> : <span className="text-sm font-medium text-secondary">No active class</span>}
        </dd>
      </dl>
    </Resource>
    <button type="button" className="flex min-h-14 w-full items-center justify-center gap-2 rounded-none border border-red-600 bg-white px-3 text-sm font-bold text-red-700 hover:bg-red-50"
      aria-haspopup="dialog" onClick={() => logoutDialog.current.showModal()}>
      <StatIcon type="logout" className="size-5" />
      Log out
    </button>
    <dialog ref={logoutDialog} className="student-logout-dialog" aria-labelledby="student-logout-title"
      aria-describedby="student-logout-description" onCancel={(event) => {
        if (loggingOut) event.preventDefault()
      }}>
      <div className="grid size-12 place-items-center rounded-full bg-red-100 text-red-700">
        <StatIcon type="logout" className="size-6" />
      </div>
      <h2 id="student-logout-title" className="mt-3 text-lg font-bold text-slate-900">Log out?</h2>
      <p id="student-logout-description" className="mt-1 text-sm text-secondary">You’ll need to sign in again to access your student portal.</p>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" autoFocus disabled={loggingOut} onClick={() => logoutDialog.current.close()}
          className="min-h-11 rounded-xl border border-blue-100 bg-blue-50 px-3 text-sm font-semibold text-blue-900 hover:bg-blue-100 disabled:opacity-60">
          Cancel
        </button>
        <button type="button" disabled={loggingOut} onClick={confirmLogout}
          className="min-h-11 rounded-xl bg-red-700 px-3 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-60">
          {loggingOut ? 'Logging out…' : 'Log out'}
        </button>
      </div>
    </dialog>
  </section>
}

export default function StudentPortal({ darkMode, onToggleTheme }) {
  const resource = useResource('/student/portal')
  const notifications = useStudentNotifications()
  const [classSearchOpen, setClassSearchOpen] = useState(false)
  const [classQuery, setClassQuery] = useState('')
  const [supportActionSlot, setSupportActionSlot] = useState(null)
  const classSearchInput = useRef(null)
  const [searchParams, setSearchParams] = useSearchParams()
  const { state } = useLocation()
  const navigateHistory = useNavigate()
  const previousView = state?.previousStudentView
  const page = searchParams.get('view')
  const view = studentViews.has(page) ? page : 'home'
  useBillingMonthChange(resource.retry, view === 'fees' || view === 'home')
  const nextResult = Math.min(...((resource.data ?? resource.previousData)?.homework ?? [])
    .filter(({ type, submission, resultAt }) => type === 'class-test' && !submission && Number.isFinite(resultAt))
    .map(({ resultAt }) => resultAt))
  const refreshPortalData = useEffectEvent(() => resource.retry())
  const scheduleNotice = notifications.data?.items?.find(({ scheduleChange }) => scheduleChange)?._id
  const lastScheduleNotice = useRef(null)
  useEffect(() => {
    if (!scheduleNotice || scheduleNotice === lastScheduleNotice.current) return
    lastScheduleNotice.current = scheduleNotice
    refreshPortalData()
  }, [scheduleNotice])
  useEffect(() => {
    if (!Number.isFinite(nextResult) || !['home', 'scores'].includes(view)) return
    const timeout = window.setTimeout(() => refreshPortalData(), Math.max(0, Math.min(nextResult - Date.now() + 250, 2_147_483_647)))
    return () => window.clearTimeout(timeout)
  }, [nextResult, view])
  const doubts = useList(['more', 'ask-doubt', 'ask-doubt-form'].includes(view) ? doubtsPath : null)
  const doubtTopics = useResource(['ask-doubt', 'ask-doubt-form'].includes(view) ? `${doubtsPath}/lessons` : null)
  const syllabus = useResource(view === 'syllabus' ? '/student/syllabus' : null)
  useEffect(() => {
    if (view === 'class-details') window.scrollTo(0, 0)
  }, [view])
  useEffect(() => {
    if (view === 'classes' && classSearchOpen) classSearchInput.current?.focus({ preventScroll: true })
  }, [view, classSearchOpen])
  const selection = searchParams.get('category')
  const category = (view === 'learn' && Object.hasOwn(categories, selection))
    || (view === 'homework' && selection === 'Pending') ? selection : ''
  const data = resource.data
  const learningBatchId = view === 'learn' ? searchParams.get('batch') : null
  const learningBatch = data?.classes.find(({ _id }) => _id === learningBatchId)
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

  function refreshNotificationView(next) {
    if (['home', 'classes', 'homework', 'learn', 'scores', 'submissions'].includes(next)) resource.retry()
    if (next === 'ask-doubt') {
      clearCachedRequest(`${doubtsPath}?page=1`)
      doubts.setPage(1)
      doubts.retry()
    }
  }

  function navigate(next, nextCategory = '', replace = false, batchId, classSlot) {
    if (next === 'fees') resource.retry()
    if (next === 'notifications') void notifications.markRead()
    if (view === 'more' && notifications.unreadByView[next] > 0) {
      void notifications.markViewRead(next)
      refreshNotificationView(next)
    }
    if (next !== 'classes') {
      setClassSearchOpen(false)
      setClassQuery('')
    }
    const params = new URLSearchParams(searchParams)
    if (classSlot) params.set('slot', classSlot)
    else params.delete('slot')
    if (batchId) params.set('batch', batchId)
    else params.delete('batch')
    if (next === 'profile' && view === 'home') params.set('from', 'home')
    else params.delete('from')
    if (next === 'home') params.delete('view')
    else params.set('view', next)
    if (nextCategory) params.set('category', nextCategory)
    else params.delete('category')
    if (params.toString() !== searchParams.toString()) {
      setSearchParams(params, {
        replace,
        state: replace ? null : { previousStudentView: view, studentReturn: next === previousView },
      })
    }
    window.scrollTo(0, 0)
  }

  function goBack(fallback) {
    if (previousView) navigateHistory(-1)
    else navigate(fallback, '', true)
  }

  if (view === 'class-details') {
    const slotKey = searchParams.get('slot')
    const slot = data?.upcoming && classSlotKey(data.upcoming) === slotKey ? data.upcoming
      : [...upcomingSlots, ...data?.completedClasses ?? []].find((item) => classSlotKey(item) === slotKey)
    if (slot) return <UpcomingClassDetails slot={slot} subject={subject} fromHome onBack={() => goBack('home')} />
  }

  const morePage = moreViews.find((item) => item.view === view)
  const askingDoubt = view === 'ask-doubt-form'
  const pageTitle = morePage?.label ?? { classes: 'Upcoming Classes', 'class-details': 'Class details', homework: 'Homework', dictionary: 'Dictionary', more: 'More', 'ask-doubt-form': 'Ask Doubt', notifications: 'Notifications' }[view]
  const openedFromHome = view === 'profile' && searchParams.get('from') === 'home'
  const backView = askingDoubt ? 'ask-doubt' : morePage && !openedFromHome ? 'more' : 'home'
  const backLabel = previousView && previousView !== backView ? 'Back' : askingDoubt ? 'Back to My doubts' : backView === 'more' ? 'Back to More' : 'Back to home'
  const hideFooter = ['scores', 'submissions', 'fees', 'profile', 'ask-doubt', 'ask-doubt-form', 'notifications', 'support'].includes(view)
  return <div className={`student-shell${view === 'home' ? ' student-home' : ''}${view === 'classes' ? ' student-classes-shell' : ''}`}>
    {pageTitle ? <header className={`student-top student-page-top${view === 'classes' || view === 'support' ? ' student-classes-top' : ''}`}>
      <button className="student-icon-button student-back-button" type="button" aria-label={backLabel} onClick={() => goBack(backView)}>
        <ArrowLeft size={23} aria-hidden="true" />
      </button>
      <div className={view === 'classes' ? 'student-class-heading' : 'min-w-0'} data-search-open={view === 'classes' && classSearchOpen}>
        <div className="student-page-heading-copy">
          <h1 id={`student-${view}-title`} className="font-bold">{pageTitle}</h1>
        </div>
        {view === 'classes' && <div id="student-class-search" className="student-class-search" inert={!classSearchOpen}>
          <input ref={classSearchInput} type="search" aria-label="Search classes" placeholder="Search classes"
            value={classQuery} onChange={(event) => setClassQuery(event.target.value)} />
        </div>}
      </div>
      {view === 'support' && <div ref={setSupportActionSlot} />}
      {view === 'classes' && <button type="button" className="student-icon-button"
        aria-label={classSearchOpen ? 'Close class search' : 'Search classes'}
        aria-expanded={classSearchOpen} aria-controls="student-class-search"
        onClick={() => setClassSearchOpen((open) => !open)}>
        {classSearchOpen ? <X size={21} aria-hidden="true" /> : <Search size={21} aria-hidden="true" />}
      </button>}
    </header> : <header className="student-top student-brand-top">
      <button className="student-brand py-2" type="button" aria-label={data?.organization.name ? undefined : 'Student home'} onClick={() => navigate('home')}>
        {data?.organization.logo && <img key={data.organization.logo} src={data.organization.logo} alt=""
          referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true }}
          className="student-brand-logo size-8 shrink-0 rounded-full bg-white object-contain" />}
        <BookOpen size={29} className="shrink-0" fill="#43c0bf" color="#077978" aria-hidden="true" />
        <span className="min-w-0">
          {resource.loading ? <StudentNameSkeleton /> : data?.organization.name && <strong className="wrap-anywhere">{data.organization.name}</strong>}
        </span>
      </button>
      <button className="student-icon-button student-theme-toggle" type="button" aria-label="Dark mode" aria-pressed={darkMode}
        title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'} onClick={onToggleTheme}>
        <Moon className="student-theme-moon" size={21} fill="currentColor" aria-hidden="true" />
        <Sun className="student-theme-sun" size={22} fill="currentColor" aria-hidden="true" />
      </button>
      <button className="student-icon-button relative" type="button"
        aria-label={notifications.unread ? `Notifications, ${notifications.unread} unread` : 'Notifications'}
        onClick={() => navigate('notifications')}>
        <Bell size={22} aria-hidden="true" />
        {notifications.unread > 0 && <span aria-hidden="true"
          className="absolute top-0 right-0 min-w-4 rounded-full bg-red-700 px-0.5 text-center text-[0.6rem] leading-4 font-bold text-white">
          {notifications.unread > 99 ? '99+' : notifications.unread}
        </span>}
      </button>
      {view === 'home' && <button className="student-icon-button" type="button" aria-label="Open profile" onClick={() => navigate('profile')}>
        <span className="student-profile-icon text-xs font-bold" aria-hidden="true">
          {profileInitials(data?.student.name) || <CircleUserRound size={21} />}
        </span>
      </button>}
    </header>}
    <main className={`student-main${hideFooter ? ' student-main-without-footer' : ''}`}>
      {view === 'profile' ? <Profile resource={resource} /> : view === 'homework'
        ? <StudentHomework key={category} resource={resource} initialFilter={category === 'Pending' ? 'Pending' : 'All'} />
        : view === 'submissions' ? <StudentHomework key="submissions" resource={resource} submittedOnly />
        : view === 'more' ? <StudentMore onNavigate={navigate} unreadByView={notifications.unreadByView} />
        : view === 'ask-doubt' ? <LessonDoubts path={doubtsPath} doubts={doubts} organizationLogo={data?.organization.logo}
          onAsk={() => navigate('ask-doubt-form')} />
        : askingDoubt ? <div className="pt-2"><AskDoubt path={doubtsPath} portal={resource} topics={doubtTopics} onSent={() => {
          if (doubts.page === 1) doubts.retry()
          else doubts.setPage(1)
          goBack('ask-doubt')
        }} /></div>
        : view === 'dictionary' ? <StudentDictionary />
        : view === 'notifications' ? <StudentNotifications onOpen={(next, item) => {
          refreshNotificationView(next)
          if (item.classSlot) navigate('class-details', '', false, undefined, item.classSlot)
          else navigate(next)
        }} />
        : view === 'weak-areas' ? <WeakAreas />
        : view === 'study-feedback' ? <StudyFeedback />
        : view === 'support' ? <SupportPage actionSlot={supportActionSlot} />
        : view === 'syllabus' ? <Resource resource={syllabus}>
          {syllabus.data && <SyllabusCompletion chapters={syllabus.data} />}
        </Resource>
        : view === 'home' && resource.loading ? <StudentDashboardSkeleton />
        : <Resource resource={resource}>
        {data && <>
          {view === 'home' && <Home data={data} upcomingSlots={upcomingSlots} groups={groups} subject={subject} onNavigate={navigate} onLearn={(id) => navigate('learn', id)} />}
          {view === 'learn' && (learningBatchId && !learningBatch
            ? <p className="student-panel text-sm text-secondary">This batch is unavailable.</p>
            : <LearningView
              resources={learningBatch ? data.resources.filter(({ batchId }) => batchId === learningBatchId) : data.resources}
              lessons={learningBatch ? lessonEntries.filter(({ plan }) => plan.batchId === learningBatchId) : libraryLessons}
              category={category} subject={subject} title={learningBatch?.name} />)}
          {view === 'classes' && <ClassesView slots={upcomingSlots} completed={data.completedClasses ?? []} query={classSearchOpen ? classQuery : ''} subject={subject} />}
          {view === 'class-details' && <p className="student-panel text-sm text-secondary">This session is no longer on your upcoming timetable.</p>}
          {view === 'class-details' && <p className="student-panel text-sm text-secondary">This class is no longer available.</p>}
          {view === 'fees' && <FeesView fees={data.fees} />}
          {view === 'scores' && <ExamScores assignments={data.homework} />}
        </>}
      </Resource>}
    </main>
    {!hideFooter && <StudentNavigation activeView={morePage ? 'more' : view}
      onNavigate={navigate} unread={notifications.unread} />}
  </div>
}
