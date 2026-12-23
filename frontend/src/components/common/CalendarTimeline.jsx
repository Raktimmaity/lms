const dateLabel = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
})

function DayBadge({ date }) {
  const value = new Date(`${date}T00:00:00Z`)
  const parts = Object.fromEntries(dateLabel.formatToParts(value).map(({ type, value }) => [type, value]))
  return <time dateTime={date} aria-label={dateLabel.format(value)}
    className="relative z-1 w-14 shrink-0 overflow-hidden rounded-xl border border-border bg-white text-center shadow-sm">
    <span aria-hidden="true" className="block bg-primary px-1 py-1 text-xs leading-none font-bold text-white uppercase">{parts.month}</span>
    <span aria-hidden="true" className="block px-0.5 py-1">
      <span className="block text-xl leading-none font-bold text-heading">{parts.day}</span>
      <span className="mt-0.5 block whitespace-nowrap text-[0.625rem] leading-none text-secondary">{parts.weekday}, {parts.year}</span>
    </span>
  </time>
}

export default function CalendarTimeline({ items, label, renderItem, getKey = (item) => item._id }) {
  const byDate = new Map()
  for (const item of items) {
    if (!byDate.has(item.date)) byDate.set(item.date, [])
    byDate.get(item.date).push(item)
  }

  return <ul aria-label={label} className="space-y-3">
    {[...byDate.keys()].sort((a, b) => b.localeCompare(a)).map((date) => <li key={date}
      className="relative flex items-center before:absolute before:-top-3 before:bottom-1/2 before:left-7 before:w-px before:bg-violet-300 first:before:hidden after:absolute after:top-1/2 after:bottom-0 after:left-7 after:w-px after:bg-violet-300 last:after:hidden">
      <DayBadge date={date} />
      <span aria-hidden="true" className="w-2 shrink-0 border-t border-violet-300" />
      <ul className="min-w-0 flex-1 divide-y divide-violet-100 rounded-xl border border-violet-100 bg-white">
        {byDate.get(date).sort((a, b) => a.startTime.localeCompare(b.startTime)).map((item) =>
          <li key={getKey(item)} className="relative">{renderItem(item)}</li>)}
      </ul>
    </li>)}
  </ul>
}
