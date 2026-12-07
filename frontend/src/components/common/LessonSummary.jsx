const dateFormatter = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })

export function LessonDate({ value }) {
  if (!value) return null
  return <time dateTime={value}>{dateFormatter.format(new Date(`${value}T00:00:00Z`))}</time>
}

export default function LessonSummary({ plan }) {
  return <div className="min-w-0 space-y-1.5 text-sm wrap-anywhere">
    <p className="text-xs font-semibold text-secondary"><LessonDate value={plan.date} /> · {plan.startTime}–{plan.endTime}</p>
    <p className="font-bold">{plan.title}</p>
    <p className="text-xs text-secondary">Chapter: {plan.chapter} · Topic: {plan.topic}</p>
    <p className="whitespace-pre-wrap">{plan.discussion}</p>
  </div>
}
