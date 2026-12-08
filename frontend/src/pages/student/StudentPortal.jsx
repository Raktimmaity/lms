import { ArrowRight, Bell, BookOpen, BookOpenText, CalendarDays, ChevronRight, CircleUserRound, ClipboardPenLine, GraduationCap, House, Leaf, WalletCards } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { Action, Resource } from '../../components/admin/ui.jsx'
import LessonSummary, { LessonDate } from '../../components/common/LessonSummary.jsx'
import LessonContent from '../../components/common/LessonContent.jsx'
import HomeworkSummary from '../../components/common/HomeworkSummary.jsx'
import PortalNavButton from '../../components/common/PortalNavButton.jsx'
import { HomeworkAttachments, HomeworkFileViewer, HomeworkUpload } from '../../components/common/HomeworkFiles.jsx'
import { classTypeLabel, pretty } from '../../components/admin/options.js'
import { useResource } from '../../hooks/useResource.js'
import { signOut } from '../../services/api.js'
import { categories } from './categories.js'
import './studentPortal.css'

const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })
const hour = new Intl.DateTimeFormat('en-IN', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' })

function formatTime(time) {
  const [hours, minutes] = time.split(':').map(Number)
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`
}

function formatSlot(slot) {
  return `${pretty(slot.weekday)}, ${formatTime(slot.startTime)}${slot.endTime ? ` – ${formatTime(slot.endTime)}` : ''}`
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
  return <button type="button" onClick={onOpen} className="student-upcoming">
    <GraduationCap className="student-upcoming-art" fill="currentColor" aria-hidden="true" />
    <span className="student-upcoming-badge"><CalendarDays size={13} aria-hidden="true" /> Upcoming Class</span>
    <strong className="mt-2 block text-xl leading-tight tracking-tight wrap-anywhere min-[390px]:text-[1.45rem]">{slot.name}</strong>
    {slot.lessonPlan && <span className="mt-1 block text-xs wrap-anywhere">{slot.lessonPlan.topic}</span>}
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

function WordOfDay({ word }) {
  return <section className="student-word">
    <h2 className="flex items-center gap-2 text-sm font-bold"><Leaf size={18} stroke="#17814f" fill="#87d7a3" aria-hidden="true" /> Word of the Day</h2>
    <p className="my-1 text-xl font-bold wrap-anywhere">{word.title}</p>
    <p className="text-sm whitespace-pre-wrap wrap-anywhere">{word.content}</p>
  </section>
}

function Home({ data, groups, onNavigate, onLearn, subject }) {
  const word = data.resources.find(({ category }) => category === 'WORD_OF_DAY')
  return <div className="space-y-3">
    <Greeting student={data.student} subject={subject} />
    {data.upcoming && <Upcoming slot={data.upcoming} onOpen={() => onNavigate('classes')} />}
    {(data.homework?.length > 0 || data.fees) && <div className="flex flex-wrap gap-2">
      {data.homework?.length > 0 && <button type="button" onClick={() => onNavigate('homework')} className="student-quick-tile student-tone-pink">
        <ClipboardPenLine size={24} aria-hidden="true" />
        <span className="text-xs font-semibold">Homework</span>
        <strong className="text-sm text-pink-800">{data.homework.length} assigned</strong>
      </button>}
      {data.fees && <button type="button" onClick={() => onNavigate('fees')} className="student-quick-tile">
        <WalletCards size={24} aria-hidden="true" />
        <span className="text-xs font-semibold">Fees</span>
        <strong className="text-sm text-emerald-800">{data.fees.pendingFees ? `${money.format(data.fees.pendingFees)} due` : 'Up to date'}</strong>
      </button>}
    </div>}
    {groups.length > 0 && <Explore groups={groups} onOpen={onLearn} subject={subject} />}
    {word && <WordOfDay word={word} />}
  </div>
}

function LearningView({ resources, category, subject }) {
  const visible = category ? resources.filter((item) => item.category === category) : resources
  return <section className="space-y-2">
    <h1 className="student-page-title wrap-anywhere">{categories[category]?.title ?? `Explore ${subject}`}</h1>
    {visible.map((item) => <article key={item._id} className="student-panel">
      <p className="text-xs font-semibold text-blue-800">{categories[item.category]?.title}</p>
      <h2 className="mt-1 font-bold wrap-anywhere">{item.title}</h2>
      <p className="mt-2 text-sm whitespace-pre-wrap wrap-anywhere">{item.content}</p>
    </article>)}
  </section>
}

function ClassesView({ classes, subject }) {
  return <section className="space-y-2"><h1 className="student-page-title">Classes</h1>
    {classes.map((item) => <article key={item._id} className="student-panel">
      <h2 className="font-bold wrap-anywhere">{item.name}</h2>
      <p className="text-xs text-secondary wrap-anywhere">{classTypeLabel(item, subject)}</p>
      <ul className="mt-2 space-y-1 text-sm text-secondary">
        {item.schedule.map((slot, index) => <li key={index}>{formatSlot(slot)}</li>)}
      </ul>
      {item.lessonPlans?.length > 0 && <ul className="mt-3 space-y-2 border-t border-blue-100 pt-3">
        {item.lessonPlans.map((plan) => <li key={plan._id} className="rounded-xl bg-blue-50 p-3">
          <LessonSummary plan={plan} />
          <LessonContent plan={plan} materialEndpoint={`/student/lesson-plans/${plan._id}/materials`} />
        </li>)}
      </ul>}
    </article>)}
  </section>
}

function FeesView({ fees }) {
  return <section className="space-y-2"><h1 className="student-page-title">Fees</h1>
    <div className="student-panel">
      <p className="text-sm font-semibold">Pending fees</p>
      <p className="mt-1 text-xl font-bold text-blue-800">{money.format(fees.pendingFees)}</p>
      {fees.nextDueDate && <p className="mt-2 text-sm text-secondary">
        {fees.pendingFees ? 'Oldest due date' : 'Next due date'} {date.format(new Date(`${fees.nextDueDate}T00:00:00Z`))}
      </p>}
    </div>
  </section>
}

function StudentHomework({ assignment, onSubmitted }) {
  const [preview, setPreview] = useState(false)
  const path = `/student/homework/${assignment._id}`
  const submission = assignment.submission

  return <article className="student-panel space-y-3">
    <HomeworkSummary assignment={assignment} className={assignment.className} />
    <HomeworkAttachments files={assignment.attachments} endpoint={`${path}/attachments`} />
    {submission ? <div className="space-y-2 border-t border-border pt-2">
      <p className="text-sm font-semibold">{submission.reviewedAt ? 'Reviewed' : 'Submitted'}</p>
      <Action quiet onClick={() => setPreview(true)}>Preview your submission</Action>
      {submission.remarks && <div className="rounded-lg bg-blue-50 p-2.5 text-sm">
        <p className="font-semibold">Teacher’s remarks</p>
        <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{submission.remarks}</p>
      </div>}
    </div> : <HomeworkUpload path={`${path}/submission`} action="Submit homework" onUploaded={onSubmitted} />}
    {preview && <HomeworkFileViewer file={submission.file} path={`${path}/submission/file`} onClose={() => setPreview(false)} />}
  </article>
}

function HomeworkView({ assignments, onSubmitted }) {
  return <section className="space-y-2"><h1 className="student-page-title">Homework</h1>
    {assignments.map((assignment) => <StudentHomework key={assignment._id} assignment={assignment} onSubmitted={onSubmitted} />)}
  </section>
}

function Profile({ data }) {
  return <section className="space-y-2"><h1 className="student-page-title">Profile</h1>
    <div className="student-panel">
      {data && <><p className="font-bold wrap-anywhere">{data.student.name}</p><p className="mt-1 text-sm text-secondary wrap-anywhere">{data.organization.name}</p></>}
      <div className="mt-3 flex flex-wrap gap-2">
        <Action quiet to="/change-password">Change password</Action>
        <Action quiet onClick={() => signOut().catch((error) => toast.error(error.message))}>Log out</Action>
      </div>
    </div>
  </section>
}

export default function StudentPortal() {
  const resource = useResource('/student/portal')
  const [view, setView] = useState('home')
  const [category, setCategory] = useState('')
  const data = resource.data
  const subject = data?.organization.primarySubject || 'English'
  const groups = Object.keys(categories).filter((id) => id !== 'WORD_OF_DAY' && data?.resources.some((item) => item.category === id))
  const navigation = [
    ['home', 'Home', House, true],
    ['learn', 'Learn', BookOpenText, Boolean(data?.resources.length)],
    ['classes', 'Classes', CalendarDays, Boolean(data?.classes.length)],
    ['profile', 'Profile', CircleUserRound, true],
  ]

  function navigate(next, nextCategory = '') {
    setCategory(nextCategory)
    setView(next)
    window.scrollTo(0, 0)
  }

  return <div className="student-shell">
    <header className="student-top">
      <button className="student-brand" type="button" onClick={() => navigate('home')}>
        <BookOpen size={29} fill="#43c0bf" color="#077978" aria-hidden="true" />
        <span className="min-w-0"><strong className="truncate">Lexora</strong><small>Student Portal</small></span>
      </button>
      <button className="student-icon-button" type="button" aria-label="Notifications" onClick={() => toast('No notifications to display.')}><Bell size={22} /></button>
    </header>
    <main className="student-main">
      {view === 'profile' ? <Profile data={data} /> : <Resource resource={resource}>
        {data && <>
          {view === 'home' && <Home data={data} groups={groups} subject={subject} onNavigate={navigate} onLearn={(id) => navigate('learn', id)} />}
          {view === 'learn' && <LearningView resources={data.resources} category={category} subject={subject} />}
          {view === 'classes' && <ClassesView classes={data.classes} subject={subject} />}
          {view === 'fees' && data.fees && <FeesView fees={data.fees} />}
          {view === 'homework' && data.homework?.length > 0 && <HomeworkView assignments={data.homework} onSubmitted={resource.retry} />}
        </>}
      </Resource>}
    </main>
    <nav className="student-bottom" aria-label="Student navigation">
      {navigation.filter((item) => item[3]).map(([id, label, Icon]) => (
        <PortalNavButton key={id} icon={Icon} label={label} active={view === id} onClick={() => navigate(id)} />
      ))}
    </nav>
  </div>
}
