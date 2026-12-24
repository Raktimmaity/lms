import { Lightbulb, Target } from 'lucide-react'
import { Resource } from '../../components/admin/ui.jsx'
import { useResource } from '../../hooks/useResource.js'

const labels = { assignment: 'Assignments', lesson: 'Lesson practice', test: 'Class tests', weekly: 'Sunday practice' }

function AreaCard({ area }) {
  const color = area.percent < 50 ? 'bg-rose-600' : area.percent < 70 ? 'bg-amber-600' : 'bg-emerald-600'
  return <article className="student-panel space-y-3">
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0 wrap-anywhere">
        {area.chapter && area.topic && <p className="text-xs font-medium text-secondary">{area.chapter}</p>}
        <h3 className="font-bold">{area.topic || area.chapter || area.title}</h3>
        <p className="text-xs text-secondary">{area.count === 1 ? 'Based on one result' : `Based on ${area.count} results`}</p>
      </div>
      <strong className={`rounded-xl px-3 py-2 text-lg tabular-nums text-white ${color}`}>{area.percent}%</strong>
    </div>
    <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-slate-200">
      <div className={`h-full rounded-full ${color}`} style={{ width: area.percent + '%' }} />
    </div>
    <dl className="space-y-1 text-sm">
      {area.sources.map(({ source, count, percent }) => <div key={source} className="flex justify-between gap-2">
        <dt className="text-secondary">{labels[source]} ({count})</dt>
        <dd className="font-semibold tabular-nums">{percent}%</dd>
      </div>)}
    </dl>
    <p className="flex gap-2 rounded-xl bg-indigo-50 p-3 text-sm leading-relaxed text-indigo-950">
      <Lightbulb size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span className="wrap-anywhere">{area.suggestion}</span>
    </p>
  </article>
}

export default function WeakAreas() {
  const resource = useResource('/student/weak-areas', { revalidate: true })
  const { items = [], threshold, ungraded } = resource.data ?? {}
  const weak = items.filter(area => area.percent < threshold)
  const strong = items.slice(weak.length)
  const card = area => <AreaCard key={JSON.stringify([area.chapter, area.topic, area.title])} area={area} />
  return <Resource resource={resource}>
    {resource.data && <div className="space-y-3 pt-2">
      <section className="flex items-center gap-3 rounded-2xl bg-linear-to-br from-indigo-700 to-violet-800 p-4 text-white">
        <Target size={32} className="shrink-0" aria-hidden="true" />
        <div>
          <h2 className="text-lg font-bold">{items.length ? `${weak.length} of ${items.length} below ${threshold}%` : 'No scores yet'}</h2>
          <p className="text-sm text-indigo-100">{!items.length ? 'Complete a practice set or graded assignment to see your progress.'
            : weak.length ? 'Start with the lowest score below.' : 'All your scores are on track.'}</p>
        </div>
      </section>
      {weak.map(card)}
      {strong.length > 0 && <details className="space-y-3">
        <summary className="cursor-pointer py-2 font-semibold">On track ({strong.length})</summary>
        {strong.map(card)}
      </details>}
      <section className="student-panel space-y-2 text-sm leading-relaxed text-secondary">
        <h2 className="font-bold text-heading">How scores work</h2>
        <p>Each graded assignment and class test counts once. For lesson practice and each Sunday test, only your latest attempt counts. Each result has equal weight within a topic.</p>
        <p>Scores below {threshold}% appear here. Tests without a chapter or topic use the test title.</p>
        {ungraded > 0 && <p>{ungraded} {ungraded === 1 ? 'submission has' : 'submissions have'} no final score yet and won’t affect your average.</p>}
      </section>
    </div>}
  </Resource>
}
