import { ArrowLeft, CalendarDays, Check, ChevronRight, FileText } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Action, Resource } from '../../components/admin/ui.jsx'
import { testSchedule } from '../../components/common/classTest.js'
import FileTypeIcon from '../../components/common/FileTypeIcon.jsx'
import { HomeworkAttachments, HomeworkFileViewer, HomeworkUpload } from '../../components/common/HomeworkFiles.jsx'
import { LessonDate } from '../../components/common/LessonSummary.jsx'

const filters = ['All', 'Pending', 'Submitted', 'Overdue']
const dateParts = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Kolkata' })
const statusColors = {
  Pending: 'bg-yellow-100 text-yellow-900',
  Submitted: 'bg-emerald-100 text-emerald-800',
  Checked: 'bg-emerald-100 text-emerald-800',
  'Auto submitted': 'bg-amber-100 text-amber-900',
  Overdue: 'bg-red-100 text-red-800',
}

function homeworkStatus(assignment, today) {
  if (assignment.submission?.autoSubmitted) return 'Auto submitted'
  if (assignment.submission?.reviewedAt) return 'Checked'
  if (assignment.submission) return 'Submitted'
  if (assignment.type === 'class-test') {
    return Date.now() >= Date.parse(assignment.startsAt) + assignment.durationMinutes * 60_000 ? 'Overdue' : 'Pending'
  }
  return assignment.dueDate && assignment.dueDate < today ? 'Overdue' : 'Pending'
}

function AssignmentStatus({ status }) {
  return <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-center text-xs font-semibold ${statusColors[status]}`}>
    {(status === 'Submitted' || status === 'Checked') && <Check size={13} aria-hidden="true" />}{status}
  </span>
}

function AssignmentSummary({ assignment, status }) {
  return <span className="flex min-w-0 items-center gap-3">
    <span className={`grid size-10 shrink-0 place-items-center rounded-full ${status === 'Submitted' || status === 'Checked'
      ? 'bg-emerald-100 text-emerald-700' : 'bg-violet-100 text-violet-700'}`}><FileText size={20} aria-hidden="true" /></span>
    <span className="min-w-0 space-y-1">
      <span className="block font-bold wrap-anywhere">{assignment.title}</span>
      {assignment.className && <span className="block text-sm text-slate-700 wrap-anywhere">Batch: {assignment.className}</span>}
      {assignment.type === 'practice' && <span className="block text-xs font-semibold text-primary-dark">
        {assignment.submission?.result
          ? `Score: ${assignment.submission.result.score} / ${assignment.submission.result.total}` : 'Practice test'}
      </span>}
      {assignment.type === 'class-test' && <span className="block text-xs font-semibold text-primary-dark">
        {assignment.submission?.result
          ? `Score: ${assignment.submission.result.score} / ${assignment.submission.result.total}` : 'Class test'}
      </span>}
      <span className="flex items-center gap-1.5 text-xs text-slate-700">
        <CalendarDays size={15} className="shrink-0" aria-hidden="true" />
        {assignment.type === 'class-test' ? testSchedule(assignment)
          : assignment.dueDate ? <>Due: <LessonDate value={assignment.dueDate} /></> : 'No due date'}
      </span>
    </span>
  </span>
}

function HomeworkDetails({ assignment, status, onBack, onSubmitted }) {
  const dialog = useRef(null)
  const [preview, setPreview] = useState(false)
  const path = `/student/homework/${assignment._id}`
  const { submission } = assignment
  const isPractice = assignment.type === 'practice'
  const isClassTest = assignment.type === 'class-test'
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  return <dialog ref={dialog} aria-labelledby="student-homework-details-title" onClose={(event) => {
    if (event.target === event.currentTarget) onBack()
  }} className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-background text-heading">
    <div className="student-shell">
      <header className="student-top student-page-top sticky top-0 z-10 border-b border-border">
        <button type="button" className="student-icon-button" aria-label="Back to homework" onClick={() => {
          dialog.current.close()
          onBack()
        }}><ArrowLeft size={23} aria-hidden="true" /></button>
        <h2 id="student-homework-details-title" className="font-bold">
          {isClassTest ? 'Class test' : submission || isPractice ? 'Homework Details' : 'Submit Homework'}
        </h2>
      </header>
      <div className="space-y-5 px-3 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] min-[390px]:px-4">
        <section className="student-panel flex flex-wrap items-start justify-between gap-2">
          <AssignmentSummary assignment={assignment} status={status} />
          <AssignmentStatus status={status} />
        </section>
        {assignment.instructions && <section className="space-y-2">
          <h3 className="font-bold">Instructions</h3>
          <p className="rounded-xl bg-violet-100/80 p-3 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">{assignment.instructions}</p>
        </section>}
        {assignment.attachments?.length > 0 && <div className="student-panel">
          <HomeworkAttachments files={assignment.attachments} endpoint={`${path}/attachments`} />
        </div>}
        <section className="space-y-2">
          <h3 className="font-bold">Your Submission</h3>
          {isPractice || isClassTest ? <div className="student-panel space-y-3">
            {!submission && <p className="text-sm text-secondary">{isClassTest
              ? 'The test opens at the scheduled time and submits your answers when time runs out.'
              : 'Switching tabs during the test will submit your answers automatically.'}</p>}
            <Action to={isClassTest ? `/student/class-tests/${assignment._id}` : `${path}/practice`}>
              {submission ? 'View results' : isClassTest ? 'Open class test' : 'Start practice test'}
            </Action>
            {submission?.remarks && <p className="whitespace-pre-wrap wrap-anywhere text-sm">
              <strong>Teacher’s remarks</strong> {submission.remarks}
            </p>}
          </div> : submission ? <div className="student-panel space-y-3">
            <button type="button" aria-haspopup="dialog" onClick={() => setPreview(true)}
              className="flex min-h-11 w-full items-center gap-3 rounded-lg text-left text-sm font-semibold text-primary-dark">
              <FileTypeIcon file={submission.file} />
              <span className="min-w-0 flex-1 wrap-anywhere">{submission.file.name}</span>
              <ChevronRight size={18} className="shrink-0" aria-hidden="true" />
            </button>
            {submission.remarks && <div className="rounded-lg bg-violet-50 p-3 text-sm">
              <p className="font-semibold">Teacher’s remarks</p>
              <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{submission.remarks}</p>
            </div>}
          </div> : <HomeworkUpload path={`${path}/submission`} onUploaded={onSubmitted} />}
        </section>
      </div>
    </div>
    {preview && <HomeworkFileViewer file={submission.file} path={`${path}/submission/file`} onClose={() => setPreview(false)} />}
  </dialog>
}

export default function StudentHomework({ resource }) {
  const [filter, setFilter] = useState('All')
  const [selected, setSelected] = useState(null)
  const parts = Object.fromEntries(dateParts.formatToParts(new Date()).map(({ type, value }) => [type, value]))
  const today = `${parts.year}-${parts.month}-${parts.day}`
  const assignments = resource.data?.homework ?? []
  const visible = assignments.filter((assignment) => {
    if (filter === 'All') return true
    if (filter === 'Submitted') return Boolean(assignment.submission)
    return homeworkStatus(assignment, today) === filter
  })

  return <section aria-labelledby="student-homework-title" className="space-y-3">
    <h1 id="student-homework-title" className="student-page-title">Homework</h1>
    <div role="group" aria-label="Filter homework by status" className="grid grid-cols-4 gap-1.5">
      {filters.map((label) => <button type="button" key={label} aria-pressed={filter === label} onClick={() => setFilter(label)}
        className="min-h-11 rounded-xl border border-border bg-white px-1 text-xs font-semibold aria-pressed:border-primary-dark aria-pressed:bg-primary-dark aria-pressed:text-white min-[390px]:text-sm">
        {label}
      </button>)}
    </div>
    <Resource resource={resource}>
      {visible.length ? <ul className="space-y-2">
        {visible.map((assignment) => {
          const status = homeworkStatus(assignment, today)
          return <li key={assignment._id}>
            <button type="button" aria-haspopup="dialog" onClick={() => setSelected(assignment)}
              className="flex w-full items-center justify-between gap-2 rounded-2xl border border-border bg-white p-3 text-left shadow-sm">
              <AssignmentSummary assignment={assignment} status={status} />
              <span className="flex max-w-[45%] shrink-0 items-center gap-1.5">
                <AssignmentStatus status={status} />
                <ChevronRight size={18} className="text-secondary" aria-hidden="true" />
              </span>
            </button>
          </li>
        })}
      </ul> : <p className="student-panel text-sm text-secondary">
        {filter === 'All' ? 'No homework assigned yet.' : `No ${filter.toLowerCase()} homework.`}
      </p>}
    </Resource>
    {selected && <HomeworkDetails assignment={selected} status={homeworkStatus(selected, today)} onBack={() => setSelected(null)}
      onSubmitted={(submission) => {
        setSelected((assignment) => assignment && { ...assignment, submission })
        resource.retry()
      }} />}
  </section>
}
