import { useEffect, useId, useRef, useState } from 'react'
import { formatTime } from './formatTime.js'

const dateFormatter = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' })

export function LessonDate({ value }) {
  if (!value) return null
  return <time dateTime={value}>{dateFormatter.format(new Date(`${value}T00:00:00Z`))}</time>
}

export function LessonCompletionBadge() {
  return <span className="inline-flex rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">Completed</span>
}

function LessonDiscussion({ discussion }) {
  const id = useId()
  const preview = useRef(null)
  const [expanded, setExpanded] = useState(false)
  const [overflows, setOverflows] = useState(false)
  const firstLine = discussion.split(/\r?\n/, 1)[0]

  useEffect(() => {
    const line = preview.current
    function measure() {
      setOverflows(discussion !== firstLine || line.scrollWidth > line.clientWidth)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(line)
    return () => observer.disconnect()
  }, [discussion, firstLine])

  return <div className={expanded ? 'relative' : 'relative flex items-center gap-2'}>
    <span ref={preview} aria-hidden="true" className="invisible absolute inset-x-0 top-0 truncate">{firstLine}</span>
    <p id={id} className={expanded ? 'whitespace-pre-wrap' : 'min-w-0 truncate'}>{expanded ? discussion : firstLine}</p>
    {overflows && <button type="button" aria-expanded={expanded} aria-controls={id}
      className="min-h-11 shrink-0 text-xs font-semibold text-primary-dark underline underline-offset-2 focus-visible:outline-2"
      onClick={() => setExpanded((value) => !value)}>
      {expanded ? 'See less' : 'See more'}
    </button>}
  </div>
}

export default function LessonSummary({ plan, showDate = true, showDiscussion = true, collapseDiscussion = false }) {
  return <div className="min-w-0 space-y-1.5 text-sm wrap-anywhere">
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <p className="font-bold">{plan.title}</p>
      {plan.completedAt && <LessonCompletionBadge />}
    </div>
    <p className="text-xs text-secondary">{plan.chapter} · {plan.topic}</p>
    {(showDate || !plan.allDay) && <p className="text-xs font-semibold text-secondary">
      {showDate && <LessonDate value={plan.date} />}
      {!plan.allDay && <>{showDate && ' · '}{formatTime(plan.startTime)} – {formatTime(plan.endTime)}</>}
    </p>}
    {showDiscussion && (collapseDiscussion
      ? <LessonDiscussion key={plan.discussion} discussion={plan.discussion} />
      : <p className="whitespace-pre-wrap">{plan.discussion}</p>)}
  </div>
}
