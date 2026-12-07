import { ArrowRight, Bell, BookOpen, CalendarDays, ChevronRight, GraduationCap, House, Leaf, Menu, UserRound, WalletCards } from 'lucide-react'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { Action, Resource } from '../../components/admin/ui.jsx'
import { pretty } from '../../components/admin/options.js'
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

function Greeting({ student }) {
  const hours = Number(hour.format())
  const daypart = hours < 12 ? 'morning' : hours < 17 ? 'afternoon' : 'evening'
  return <section className="student-greeting">
    <div>
      <h1 className="text-xl leading-tight font-bold tracking-tight wrap-anywhere min-[390px]:text-[1.5rem]">
        Good {daypart}, {student.name.split(' ')[0]}!
      </h1>
      <p className="mt-1 text-sm text-indigo-950">Let’s improve your English today.</p>
    </div>
    <div className="student-greeting-art" aria-hidden="true">
      <Leaf className="student-leaf student-leaf-one" /><Leaf className="student-leaf student-leaf-two" />
      <span className="student-plant-pot" /><span className="student-art-book">English</span>
    </div>
  </section>
}

function Upcoming({ slot, onOpen }) {
  return <button type="button" onClick={onOpen} className="student-upcoming">
    <GraduationCap className="student-upcoming-art" fill="currentColor" aria-hidden="true" />
    <span className="student-upcoming-badge"><CalendarDays size={13} aria-hidden="true" /> Upcoming Class</span>
    <strong className="mt-2 block text-xl leading-tight tracking-tight wrap-anywhere min-[390px]:text-[1.45rem]">{slot.name}</strong>
    <span className="mt-2 block text-xs min-[390px]:text-sm">{formatSlot(slot)}</span>
    <span className="student-upcoming-arrow"><ChevronRight size={22} aria-hidden="true" /></span>
  </button>
}

function Explore({ groups, onOpen }) {
  return <section aria-labelledby="student-explore-title">
    <div className="mb-1 flex items-center justify-between gap-2 px-0.5">
      <h2 id="student-explore-title" className="text-lg font-bold tracking-tight">Explore English</h2>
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

function Home({ data, groups, onNavigate, onLearn }) {
  const word = data.resources.find(({ category }) => category === 'WORD_OF_DAY')
  return <div className="space-y-3">
    <Greeting student={data.student} />
    {data.upcoming && <Upcoming slot={data.upcoming} onOpen={() => onNavigate('classes')} />}
    {data.fees && <button type="button" onClick={() => onNavigate('fees')} className="student-fee-tile">
      <WalletCards size={24} aria-hidden="true" />
      <span className="text-xs font-semibold">Fees</span>
      <strong className="text-sm">{data.fees.pendingFees ? `${money.format(data.fees.pendingFees)} due` : 'Up to date'}</strong>
    </button>}
    {groups.length > 0 && <Explore groups={groups} onOpen={onLearn} />}
    {word && <WordOfDay word={word} />}
  </div>
}

function LearningView({ resources, category }) {
  const visible = category ? resources.filter((item) => item.category === category) : resources
  return <section className="space-y-2">
    <h1 className="student-page-title">{categories[category]?.title ?? 'Explore English'}</h1>
    {visible.map((item) => <article key={item._id} className="student-panel">
      <p className="text-xs font-semibold text-blue-800">{categories[item.category]?.title}</p>
      <h2 className="mt-1 font-bold wrap-anywhere">{item.title}</h2>
      <p className="mt-2 text-sm whitespace-pre-wrap wrap-anywhere">{item.content}</p>
    </article>)}
  </section>
}

function ClassesView({ classes }) {
  return <section className="space-y-2"><h1 className="student-page-title">Classes</h1>
    {classes.map((item) => <article key={item._id} className="student-panel">
      <h2 className="font-bold wrap-anywhere">{item.name}</h2>
      <ul className="mt-2 space-y-1 text-sm text-secondary">
        {item.schedule.map((slot, index) => <li key={index}>{formatSlot(slot)}</li>)}
      </ul>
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
  const groups = Object.keys(categories).filter((id) => id !== 'WORD_OF_DAY' && data?.resources.some((item) => item.category === id))
  const navigation = [
    ['home', 'Home', House, true],
    ['learn', 'Learn', BookOpen, Boolean(data?.resources.length)],
    ['classes', 'Classes', CalendarDays, Boolean(data?.classes.length)],
    ['profile', 'Profile', UserRound, true],
  ]

  function navigate(next, nextCategory = '') {
    setCategory(nextCategory)
    setView(next)
    window.scrollTo(0, 0)
  }

  return <div className="student-shell">
    <header className="student-top">
      <button className="student-icon-button" type="button" aria-label="Open account menu" onClick={() => navigate('profile')}><Menu size={22} /></button>
      <button className="student-brand" type="button" onClick={() => navigate('home')}>
        <BookOpen size={29} fill="#43c0bf" color="#077978" aria-hidden="true" />
        <span><strong>English Tuition</strong><small>Student Portal</small></span>
      </button>
      <button className="student-icon-button" type="button" aria-label="Notifications" onClick={() => toast('No notifications to display.')}><Bell size={22} /></button>
    </header>
    <main className="student-main">
      {view === 'profile' ? <Profile data={data} /> : <Resource resource={resource}>
        {data && <>
          {view === 'home' && <Home data={data} groups={groups} onNavigate={navigate} onLearn={(id) => navigate('learn', id)} />}
          {view === 'learn' && <LearningView resources={data.resources} category={category} />}
          {view === 'classes' && <ClassesView classes={data.classes} />}
          {view === 'fees' && data.fees && <FeesView fees={data.fees} />}
        </>}
      </Resource>}
    </main>
    <nav className="student-bottom" aria-label="Student navigation">
      {navigation.filter((item) => item[3]).map(([id, label, Icon]) => (
        <button type="button" key={id} aria-current={view === id ? 'page' : undefined} onClick={() => navigate(id)}>
          <Icon size={23} aria-hidden="true" />{label}
        </button>
      ))}
    </nav>
  </div>
}
