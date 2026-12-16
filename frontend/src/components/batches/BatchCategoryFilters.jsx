import { batchCategories, batchLabels } from './batchPolicy.js'

export default function BatchCategoryFilters({ counts, selected, onChange }) {
  return <div className="mb-3 space-y-3">
    {counts && <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {[
        ['total', 'Total Batches'], ['regular', 'Regular Batches'],
        ['special', 'Special Batches'], ['private', 'Private Rooms'],
      ].map(([key, label]) => <div key={key} className="rounded-xl border border-border bg-surface px-3 py-2">
        <dt className="text-xs font-medium text-secondary">{label}</dt>
        <dd className="mt-1 text-xl font-bold tabular-nums">{counts[key]}</dd>
      </div>)}
    </dl>}
    <div role="group" aria-label="Filter batches by type" className="flex flex-wrap gap-2">
      {['', ...batchCategories].map((category) => <button key={category} type="button"
        aria-pressed={selected === category} onClick={() => onChange(category)}
        className="min-h-10 rounded-full border border-border px-3 text-sm font-semibold aria-pressed:border-primary aria-pressed:bg-primary-light aria-pressed:text-primary-dark">
        {batchLabels[category] ?? 'All'}
      </button>)}
    </div>
  </div>
}
