import { CalendarDays, ChevronRight, GraduationCap, Layers3, LayoutGrid, List, LockKeyhole, Plus, Sparkles, UsersRound } from 'lucide-react'
import { classTypeLabel, pretty } from '../../components/admin/options.js'
import { Action, Pagination, Resource } from '../../components/admin/ui.jsx'
import { batchAccessLabel, batchCategories, batchCategory, batchLabels } from '../../components/batches/batchPolicy.js'
import { groupSchedule } from '../../components/batches/weeklySchedule.js'
import { formatTime } from '../../components/common/formatTime.js'

const categories = {
  regular: { Icon: GraduationCap, tone: 'bg-blue-800', action: 'See all students' },
  special: { Icon: Sparkles, tone: 'bg-violet-800', action: 'Manage access' },
  private: { Icon: LockKeyhole, tone: 'bg-amber-800', action: 'Share room' },
}

export function RoomBadges({ batch }) {
  const kind = batchCategory(batch)
  const { Icon, tone } = categories[kind]
  return <>
    <span className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-white ${tone}`}>
      <Icon size={16} aria-hidden="true" /> {batchLabels[kind]}
    </span>
    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold text-white ${batch.status === 'ACTIVE' ? 'bg-green-600' : 'bg-red-800'}`}>
      {batch.status === 'ACTIVE' ? 'Active' : 'Disabled'}
    </span>
  </>
}

function RoomCard({ batch, subject, grid, onOpen, onAction }) {
  const kind = batchCategory(batch)
  const { action } = categories[kind]
  const count = batch.participantCount ?? 0
  const noun = kind === 'private' ? 'participant' : 'student'
  const type = kind === 'private' ? batch.classTypeName : classTypeLabel(batch, subject)
  const details = [batch.privateRoom?.schoolName, batch.className, type !== batchLabels[kind] && type].filter(Boolean)
  const [first, ...rest] = groupSchedule(batch.schedule ?? [])
  const days = first?.days.map((day) => pretty(day).slice(0, 3)).join(', ')

  return <li className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
    <button type="button" onClick={() => onOpen(batch)} aria-label={`View details for ${batch.name}`}
      className="flex w-full flex-1 flex-col gap-2.5 p-3 text-left transition-colors hover:bg-background focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
      <span className="flex w-full flex-wrap items-center justify-between gap-1">
        <RoomBadges batch={batch} />
      </span>
      <span className="flex w-full items-center gap-1">
        <span className="min-w-0 flex-1">
          <span className="block font-bold leading-snug text-heading wrap-anywhere">{batch.name}</span>
          {details.length > 0 && <span className="mt-1 block text-xs font-medium text-secondary wrap-anywhere">{details.join(' · ')}</span>}
        </span>
        <ChevronRight size={18} className="shrink-0 text-secondary" aria-hidden="true" />
      </span>
      {first && <span className="flex items-start gap-1.5 text-xs font-medium text-heading">
        <CalendarDays size={15} className="shrink-0 text-primary-dark" aria-hidden="true" />
        <span>{days} · {formatTime(first.startTime)} – {formatTime(first.endTime)}
          {rest.length > 0 && <span className="font-semibold text-primary-dark"> +{rest.length} more</span>}
        </span>
      </span>}
      <span className="text-xs text-secondary wrap-anywhere">{batchAccessLabel(batch)}</span>
    </button>
    <div className={`mx-3 flex border-t border-border ${grid ? 'flex-col items-start pt-2' : 'flex-wrap items-center justify-between gap-x-2'}`}>
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-secondary">
        <UsersRound size={15} aria-hidden="true" /> {count} {noun}{count === 1 ? '' : 's'}
      </span>
      <button type="button" onClick={() => onAction(batch)} aria-label={`${action} for ${batch.name}`}
        className="inline-flex min-h-11 items-center gap-1 text-left text-[13px] font-semibold text-primary-dark hover:underline">
        {action} <ChevronRight size={15} className="shrink-0" aria-hidden="true" />
      </button>
    </div>
  </li>
}

export default function BatchList({ dashboard, page, setPage, onOpen, onAction, onCreate, category, onCategory, layout, setLayout, subject }) {
  const { batches, counts } = dashboard.data ?? {}
  const grid = layout === 'grid'
  return <section aria-labelledby="organization-batches" className="flex min-h-0 flex-1 flex-col">
    <div role="group" aria-label="Filter batches by type" className="grid grid-cols-4 gap-1.5">
      {['', ...batchCategories].map((key) => {
        const Icon = categories[key]?.Icon ?? Layers3
        return <button key={key} type="button" aria-pressed={category === key} onClick={() => onCategory(key)}
          className="flex min-w-0 flex-col items-center gap-1 rounded-2xl border border-border bg-surface py-3 text-heading shadow-sm transition-colors aria-pressed:border-primary aria-pressed:bg-primary-light aria-pressed:text-primary-dark">
          <Icon size={18} aria-hidden="true" />
          <span className="text-xl leading-tight font-bold tabular-nums">{counts?.[key || 'total'] ?? '–'}</span>
          <span className="text-xs font-medium">{batchLabels[key] ?? 'All'}</span>
        </button>
      })}
    </div>
    <div className="my-3 flex items-center justify-between gap-2">
      <h2 id="room-list-title" className="font-bold">{category ? batchLabels[category] : 'All'} rooms</h2>
      <div role="group" aria-label="Room layout" className="flex rounded-xl border border-border bg-surface p-0.5">
        {[['list', List], ['grid', LayoutGrid]].map(([mode, Icon]) => <button key={mode} type="button"
          aria-label={`Switch to ${mode} view`} aria-pressed={layout === mode} onClick={() => setLayout(mode)}
          className="grid size-10 place-items-center rounded-[10px] text-secondary aria-pressed:bg-primary-light aria-pressed:text-primary-dark">
          <Icon size={18} aria-hidden="true" />
        </button>)}
      </div>
    </div>
    <div key={`${category}-${page}-${layout}`} role="region" aria-labelledby="room-list-title" tabIndex={0}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-2 focus-visible:outline-primary">
      <Resource resource={dashboard}>
        {batches?.items.length ? <ul className={grid ? 'grid grid-cols-2 gap-2' : 'space-y-3'}>
          {batches.items.map((batch) => <RoomCard key={batch._id} batch={batch} subject={subject} grid={grid} onOpen={onOpen} onAction={onAction} />)}
        </ul> : <div className="grid justify-items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-8 text-center">
          <Layers3 className="text-primary-dark" size={28} aria-hidden="true" />
          <p className="font-semibold">{page > 1 ? 'No rooms on this page' : category ? `No ${category} rooms` : 'No rooms to show'}</p>
          {page > 1 ? <Action quiet onClick={() => setPage(1)}>First page</Action>
            : category ? <Action quiet onClick={() => onCategory('')}>Show all rooms</Action>
              : <Action onClick={onCreate}><Plus size={16} aria-hidden="true" /> Create room</Action>}
        </div>}
      </Resource>
      <Pagination list={{ data: batches, page, setPage }} />
    </div>
  </section>
}
