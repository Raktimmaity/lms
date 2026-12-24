import { ChevronRight, GraduationCap, Search, Target, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Panel, Resource } from '../../components/admin/ui.jsx'
import { profileInitials } from '../../components/common/profileInitials.js'
import { useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'

const sources = { assignment: 'Assignments', lesson: 'Lesson practice', test: 'Class tests', weekly: 'Sunday practice' }

function ProgressLink({ to, prefetch, icon, children }) {
  function preload() {
    request(prefetch).catch(() => {})
  }
  return <li>
    <Link to={to} state={{ fromProgressList: true }} onFocus={preload}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') preload() }}
      className="flex min-h-13 items-center gap-3 px-3 py-2 text-sm font-semibold hover:bg-primary-light focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-light text-xs font-bold text-primary-dark" aria-hidden="true">{icon}</span>
      <span className="min-w-0 flex-1 wrap-anywhere">{children}</span>
      <ChevronRight size={17} className="shrink-0 text-secondary" aria-hidden="true" />
    </Link>
  </li>
}

const listStyle = 'divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface shadow-sm'

function ProgressRoster({ url, className, studentLink, reportUrl }) {
  const roster = useResource(url)
  const [search, setSearch] = useState('')
  const students = roster.data?.students ?? []
  const visible = students.filter(({ name }) => name.toLowerCase().includes(search.trim().toLowerCase()))

  return <Resource resource={roster}>
    <section className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold wrap-anywhere">{className}</h2>
        <p className="text-xs text-secondary">{students.length} {students.length === 1 ? 'student' : 'students'}</p>
      </div>
      {students.length > 0 && <label className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface px-3 focus-within:ring-2 focus-within:ring-primary">
        <Search size={17} className="shrink-0 text-secondary" aria-hidden="true" />
        <input type="search" aria-label="Search students" placeholder="Search students"
          value={search} onChange={(event) => setSearch(event.target.value)} className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
      </label>}
      {visible.length ? <ul className={listStyle}>
        {visible.map(({ _id, name }) => <ProgressLink key={_id} to={studentLink(_id)} prefetch={reportUrl(_id)}
          icon={profileInitials(name) || <UserRound size={17} />}>{name}</ProgressLink>)}
      </ul> : <Panel><p className="text-sm text-secondary">{students.length ? 'No students match your search.' : 'No active students are enrolled in this class.'}</p></Panel>}
    </section>
  </Resource>
}

function AreaList({ items, threshold }) {
  return <ul className={listStyle}>
    {items.map((area) => <li key={JSON.stringify([area.chapter, area.topic, area.title])}>
      <details className="group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2.5 px-3 py-2 hover:bg-primary-light focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1 wrap-anywhere">
            {area.chapter && area.topic && <span className="block text-xs text-secondary">{area.chapter}</span>}
            <strong className="block text-sm">{area.topic || area.chapter || area.title}</strong>
            <span className="block text-xs text-secondary">{area.count} {area.count === 1 ? 'result' : 'results'}</span>
          </span>
          <strong className={`rounded-lg px-2 py-1 text-sm tabular-nums ${area.percent < 50 ? 'bg-rose-100 text-rose-900'
            : area.percent < threshold ? 'bg-amber-100 text-amber-900' : 'bg-emerald-100 text-emerald-900'}`}>{area.percent}%</strong>
          <ChevronRight size={16} className="shrink-0 text-secondary group-open:rotate-90" aria-hidden="true" />
        </summary>
        <div className="space-y-2 border-t border-border px-3 py-2.5 text-sm">
          <dl className="space-y-1">
            {area.sources.map(({ source, count, percent }) => <div key={source} className="flex justify-between gap-2">
              <dt className="text-secondary">{sources[source]} ({count})</dt>
              <dd className="font-semibold tabular-nums">{percent}%</dd>
            </div>)}
          </dl>
          <p className="rounded-lg bg-primary-light p-2 text-xs leading-relaxed text-primary-dark wrap-anywhere">{area.suggestion}</p>
        </div>
      </details>
    </li>)}
  </ul>
}

function ProgressReport({ url, className }) {
  const report = useResource(url)
  const { student, items = [], threshold, ungraded } = report.data ?? {}
  const weak = items.filter(({ percent }) => percent < threshold)
  const onTrack = items.filter(({ percent }) => percent >= threshold)
  return <Resource resource={report}>
    {student && <div className="space-y-3">
      <Panel className="flex items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-light text-primary-dark" aria-hidden="true">
          {profileInitials(student.name) || <UserRound size={20} />}
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-bold wrap-anywhere">{student.name}</h2>
          <p className="text-xs text-secondary wrap-anywhere">{className}</p>
        </div>
      </Panel>
      <section className="space-y-2" aria-labelledby="progress-weak">
        <h2 id="progress-weak" className="flex items-center gap-2 text-sm font-bold">
          <Target size={17} className="text-primary-dark" aria-hidden="true" /> Weak areas{items.length > 0 && ` · ${weak.length} below ${threshold}%`}
        </h2>
        {weak.length ? <AreaList items={weak} threshold={threshold} /> : <Panel>
          <p className="text-sm text-secondary">{items.length ? 'All graded topics are on track.' : 'No graded results or practice scores yet.'}</p>
        </Panel>}
      </section>
      {onTrack.length > 0 && <details className="space-y-2">
        <summary className="cursor-pointer py-1 text-sm font-semibold">On track ({onTrack.length})</summary>
        <AreaList items={onTrack} threshold={threshold} />
      </details>}
      {ungraded > 0 && <p className="text-xs text-secondary">{ungraded} {ungraded === 1 ? 'submission is' : 'submissions are'} awaiting a final score.</p>}
    </div>}
  </Resource>
}

export default function StudentProgress({ path }) {
  const [params] = useSearchParams()
  const className = params.get('progressClass')
  const studentId = params.get('progressStudent')
  const endpoint = path + '/student-progress'
  const classes = useResource(className ? null : endpoint + '/classes')
  const classQuery = (name) => new URLSearchParams({ className: name })
  const reportUrl = (id) => `${endpoint}/${encodeURIComponent(id)}?${classQuery(className)}`

  function selectionLink(nextClass, nextStudent) {
    const next = new URLSearchParams(params)
    next.set('progressClass', nextClass)
    if (nextStudent) next.set('progressStudent', nextStudent)
    else next.delete('progressStudent')
    return { search: next.toString() }
  }

  if (className && studentId) {
    return <ProgressReport url={reportUrl(studentId)} className={className} />
  }
  if (className) return <ProgressRoster key={className} url={`${endpoint}?${classQuery(className)}`} className={className}
    studentLink={(id) => selectionLink(className, id)} reportUrl={reportUrl} />

  return <Resource resource={classes}>
    <section aria-label="Classes">
      {classes.data?.length ? <ul className={listStyle}>
        {classes.data.map((name) => <ProgressLink key={name} to={selectionLink(name)} prefetch={`${endpoint}?${classQuery(name)}`}
          icon={<GraduationCap size={19} />}>{name}</ProgressLink>)}
      </ul> : <Panel><p className="text-sm text-secondary">No active classes are available.</p></Panel>}
    </section>
  </Resource>
}
