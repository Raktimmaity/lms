const classMonth = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' })

export default function ClassDateTile({ slot, special, whiteBackground = false }) {
  const background = whiteBackground ? 'bg-white' : special ? 'bg-violet-50' : 'bg-blue-50'
  return <time dateTime={slot.date}
    className={`flex w-13 shrink-0 flex-col items-center overflow-hidden rounded-xl text-center shadow-sm ring-1 ring-inset sm:w-15 ${background} ${special ? 'text-violet-950 ring-violet-200' : 'text-blue-950 ring-blue-200'}`}>
    <span className={`w-full py-1 text-[10px] font-bold tracking-wider text-white uppercase ${special ? 'bg-violet-600' : 'bg-blue-600'}`}>
      {classMonth.format(new Date(slot.date))}
    </span>
    <span className="mt-1 text-xl leading-none font-bold tabular-nums">{Number(slot.date.slice(-2))}</span>
    <span className="py-1 text-[11px] leading-none font-semibold capitalize">{slot.weekday.slice(0, 3).toLowerCase()}</span>
  </time>
}
