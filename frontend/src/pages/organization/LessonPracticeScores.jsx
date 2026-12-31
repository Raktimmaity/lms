import { useState } from 'react'
import { Award, ChevronDown, Search, Target, TrendingUp, Users } from 'lucide-react'
import { Resource } from '../../components/admin/ui.jsx'
import { useResource } from '../../hooks/useResource.js'

const submittedAt = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata',
})
const percent = (item) => item?.total ? Math.round(item.score / item.total * 100) : 0

function scoreTone(value) {
  if (value >= 80) return 'bg-green-100 text-green-800'
  if (value >= 50) return 'bg-amber-100 text-amber-900'
  return 'bg-red-100 text-red-800'
}

// Teachers open this from the lesson plan preview to review each student's practice attempts.
export function PracticeScoresCard({ questionCount, onOpen }) {
  return <button type="button" onClick={onOpen}
    className="flex w-full items-center gap-3 rounded-2xl border border-border bg-surface p-4 text-left shadow-sm hover:bg-primary-light sm:p-5">
    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-800">
      <Award size={20} aria-hidden="true" />
    </span>
    <span className="min-w-0 flex-1">
      <strong className="block font-bold">Student scores</strong>
      <span className="text-sm text-secondary">See every student's practice attempts and scores for these {questionCount} questions.</span>
    </span>
    <ChevronDown size={18} className="-rotate-90 shrink-0 text-secondary" aria-hidden="true" />
  </button>
}

function Stat({ Icon, label, value, tone }) {
  return <div className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 shadow-sm">
    <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={18} aria-hidden="true" /></span>
    <div className="min-w-0">
      <p className="text-xs font-semibold text-secondary">{label}</p>
      <p className="text-lg font-bold tabular-nums">{value}</p>
    </div>
  </div>
}

function StudentRow({ student }) {
  const [open, setOpen] = useState(false)
  const { attempts, best, latest } = student
  const id = `practice-attempts-${student.studentId}`
  return <li className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
    <button type="button" aria-expanded={open} aria-controls={id} disabled={!attempts.length} onClick={() => setOpen(!open)}
      className="flex w-full items-center gap-3 p-3 text-left enabled:hover:bg-primary-light sm:p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-light font-bold text-primary-dark">
        {student.name.trim().charAt(0).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1">
        <strong className="block wrap-anywhere">{student.name}</strong>
        <span className="text-xs text-secondary">
          {attempts.length ? `${attempts.length} ${attempts.length === 1 ? 'attempt' : 'attempts'} · Last ${submittedAt.format(new Date(latest.submittedAt))}`
            : 'Not attempted yet'}
        </span>
      </span>
      {best ? <span className="text-right">
        <span className={`inline-block rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${scoreTone(percent(best))}`}>
          {best.score} / {best.total}
        </span>
        <span className="mt-0.5 block text-[11px] text-secondary">Best · {percent(best)}%</span>
      </span> : <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">Pending</span>}
      {attempts.length > 0 && <ChevronDown size={18} className={`shrink-0 text-secondary transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />}
    </button>
    {open && <div id={id} className="border-t border-border bg-background/60 p-3 sm:p-4">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-secondary">
            <th scope="col" className="pb-2 font-semibold">Attempt</th>
            <th scope="col" className="pb-2 font-semibold">Score</th>
            <th scope="col" className="pb-2 font-semibold">%</th>
            <th scope="col" className="pb-2 text-right font-semibold">Submitted</th>
          </tr>
        </thead>
        <tbody>
          {[...attempts].reverse().map((item) => <tr key={item.attempt} className="border-t border-border">
            <td className="py-2 font-semibold">#{item.attempt}</td>
            <td className="py-2 tabular-nums">{item.score} / {item.total}</td>
            <td className="py-2"><span className={`rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${scoreTone(percent(item))}`}>{percent(item)}%</span></td>
            <td className="py-2 text-right text-xs text-secondary">{submittedAt.format(new Date(item.submittedAt))}</td>
          </tr>)}
        </tbody>
      </table>
    </div>}
  </li>
}

export default function LessonPracticeScores({ endpoint }) {
  const resource = useResource(endpoint)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const students = resource.data?.students ?? []
  const attempted = students.filter(({ attempts }) => attempts.length)
  const average = attempted.length
    ? Math.round(attempted.reduce((sum, { best }) => sum + percent(best), 0) / attempted.length) : 0
  const totalAttempts = attempted.reduce((sum, { attempts }) => sum + attempts.length, 0)
  const visible = students.filter((student) => student.name.toLowerCase().includes(query.trim().toLowerCase())
    && (filter === 'all' || (filter === 'attempted' ? student.attempts.length : !student.attempts.length)))

  return <Resource resource={resource}>
    <div className="space-y-4">
      <section className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
        <div className="bg-linear-to-br from-violet-700 to-indigo-950 p-4 text-white sm:p-6">
          <p className="text-sm font-semibold text-violet-100">Practice questions · {resource.data?.lessonPlan.questionCount} questions</p>
          <h3 className="mt-1 text-2xl font-bold tracking-tight wrap-anywhere">{resource.data?.lessonPlan.title}</h3>
          <p className="mt-1 text-sm text-violet-100 wrap-anywhere">{resource.data?.lessonPlan.chapter} · {resource.data?.lessonPlan.topic}</p>
        </div>
      </section>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat Icon={Users} label="Attempted" value={`${attempted.length} / ${students.length}`} tone="bg-blue-100 text-blue-800" />
        <Stat Icon={TrendingUp} label="Average best" value={`${average}%`} tone="bg-violet-100 text-violet-800" />
        <Stat Icon={Target} label="Total attempts" value={totalAttempts} tone="bg-amber-100 text-amber-900" />
        <Stat Icon={Award} label="Scored 80%+" value={attempted.filter(({ best }) => percent(best) >= 80).length} tone="bg-green-100 text-green-800" />
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative flex-1">
          <span className="sr-only">Search students</span>
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-secondary" aria-hidden="true" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search students"
            className="min-h-11 w-full rounded-xl border border-border bg-surface pr-3 pl-9 text-sm" />
        </label>
        <div role="group" aria-label="Filter students" className="flex gap-1 rounded-xl border border-border bg-surface p-1">
          {[['all', 'All'], ['attempted', 'Attempted'], ['pending', 'Not attempted']].map(([value, label]) =>
            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}
              className={`min-h-9 flex-1 rounded-lg px-3 text-xs font-semibold whitespace-nowrap ${filter === value ? 'bg-primary-dark text-white' : 'text-secondary hover:bg-primary-light'}`}>
              {label}
            </button>)}
        </div>
      </div>
      {visible.length ? <ul className="space-y-2">
        {visible.map((student) => <StudentRow key={student.studentId} student={student} />)}
      </ul> : <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-secondary">
        {students.length ? 'No students match this filter.' : 'No students are enrolled in this class yet.'}
      </p>}
    </div>
  </Resource>
}
