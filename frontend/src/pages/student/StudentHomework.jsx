import { ArrowLeft, ArrowRight, CalendarDays, ChartNoAxesCombined, Check, ChevronRight, ClipboardList, Clock3, FileText, Info, MessageSquare } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Action, Resource } from '../../components/admin/ui.jsx'
import FileTypeIcon from '../../components/common/FileTypeIcon.jsx'
import { HomeworkAttachments, HomeworkFileDescription, HomeworkFileViewer, HomeworkUpload } from '../../components/common/HomeworkFiles.jsx'
import { LessonDate } from '../../components/common/LessonSummary.jsx'
import { readPreviewFile } from '../../services/api.js'
import { homeworkStatus, homeworkToday } from './homeworkStatus.js'

const filters = ['All', 'Pending', 'Submitted', 'Overdue']
const submittedDate = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' })
const submittedTime = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short', timeZone: 'Asia/Kolkata' })
const statusColors = {
  Pending: 'bg-amber-600',
  Submitted: 'bg-green-600',
  Checked: 'bg-green-600',
  'Auto submitted': 'bg-indigo-700',
  Overdue: 'bg-red-600',
}

function AssignmentStatus({ status }) {
  return <span className={`inline-flex min-w-0 items-center gap-1 rounded-full px-2 py-0.5 text-center text-[.68rem] leading-tight font-semibold text-white ${statusColors[status]}`}>
    {(status === 'Submitted' || status === 'Checked') && <Check size={12} className="shrink-0" aria-hidden="true" />}{status}
  </span>
}

function AssignmentSummary({ assignment, status }) {
  return <span className="flex min-w-0 items-center gap-2">
    <span className={`grid size-8 shrink-0 place-items-center rounded-full text-white ${status === 'Submitted' || status === 'Checked'
      ? 'bg-emerald-800' : 'bg-violet-800'}`}><FileText size={17} aria-hidden="true" /></span>
    <span className="min-w-0 space-y-0.5">
      <span className="block text-sm leading-tight font-bold wrap-anywhere">{assignment.title}</span>
      {assignment.type === 'practice' && <span className="block text-xs font-semibold text-primary-dark">
        {assignment.submission?.result
          ? `Score: ${assignment.submission.result.score} / ${assignment.submission.result.total}` : 'Practice test'}
      </span>}
      <span className="flex flex-wrap items-center gap-x-1 gap-y-0 text-xs text-slate-700">
        <CalendarDays size={13} className="shrink-0" aria-hidden="true" />
        {assignment.dueDate ? <>Due: <LessonDate value={assignment.dueDate} /></> : 'No due date'}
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
  const submittedTimestamp = Date.parse(submission?.createdAt)
  const submittedAt = Number.isFinite(submittedTimestamp) ? new Date(submittedTimestamp) : null
  const dueAt = Date.parse(`${assignment.dueDate}T00:00:00+05:30`) + 86_400_000
  const submittedLabel = !Number.isFinite(dueAt) ? 'Submitted' : submittedAt < dueAt ? 'Submitted on time' : 'Submitted late'
  const remarks = submission?.remarks && <div className="rounded-lg bg-blue-50 p-2.5 text-xs">
    <p className="flex items-center gap-1.5 font-bold"><MessageSquare size={15} className="text-blue-700" aria-hidden="true" /> Teacher’s remarks</p>
    <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{submission.remarks}</p>
  </div>
  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  const submissionFile = submission?.file
  const attachments = assignment.attachments
  useEffect(() => {
    const paths = (attachments ?? []).slice(0, submissionFile ? 2 : 3).map((file) => `${path}/attachments/${file._id}`)
    if (submissionFile) paths.unshift(`${path}/submission/file`)
    for (const filePath of paths) void readPreviewFile(filePath).catch(() => {})
  }, [attachments, path, submissionFile])

  return <dialog ref={dialog} aria-labelledby="student-homework-details-title" onClose={(event) => {
    if (event.target === event.currentTarget) onBack()
  }} className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-background text-heading">
    <div className="student-shell">
      <header className="student-top student-page-top sticky top-0 z-10 border-b border-border">
        <button type="button" className="student-icon-button student-back-button" aria-label="Back to homework" onClick={() => {
          dialog.current.close()
          onBack()
        }}><ArrowLeft size={23} aria-hidden="true" /></button>
        <h2 id="student-homework-details-title" className="font-bold">
          {submission || isPractice ? 'Homework Details' : 'Submit Homework'}
        </h2>
      </header>
      <div className="space-y-3 px-3 pt-1 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <section className="rounded-2xl border border-blue-100 border-l-4 border-l-blue-700 bg-white p-3 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <AssignmentSummary assignment={assignment} status={status} />
            <AssignmentStatus status={status} />
          </div>
          {submittedAt && <p className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 border-t border-slate-200 pt-2 text-xs text-slate-600">
            {submittedLabel} <span aria-hidden="true">·</span>
            <time dateTime={submittedAt.toISOString()} className="inline-flex items-center gap-1">
              <Clock3 size={13} aria-hidden="true" /> {submittedDate.format(submittedAt)}, {submittedTime.format(submittedAt)}
            </time>
          </p>}
        </section>
        {assignment.instructions && <section className="space-y-1">
          <h3 className="text-sm font-bold">Instructions</h3>
          <p className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">{assignment.instructions}</p>
        </section>}
        {assignment.attachments?.length > 0 && <HomeworkAttachments files={assignment.attachments} endpoint={`${path}/attachments`} compact />}
        <section className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="text-sm font-bold">Your Submission</h3>
            {submittedAt && <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[.68rem] text-slate-700">
              Submitted {submittedDate.format(submittedAt)}
            </span>}
          </div>
          {isPractice && submission?.autoSubmitted ? <div className="student-panel space-y-2.5">
            <p className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-[.68rem] font-medium text-violet-900">
              <Info size={13} aria-hidden="true" /> Automatically submitted
            </p>
            {submission.result && <div className="grid grid-cols-2 items-center divide-x divide-slate-200">
              <div className="flex min-w-0 items-center gap-2 pr-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600">
                  <ClipboardList size={17} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-bold">{submission.result.total} {submission.result.total === 1 ? 'Question' : 'Questions'}</p>
                  <p className="text-[.68rem] text-slate-600">Auto-scored</p>
                </div>
              </div>
              <div className="pl-2 text-right">
                <p className="text-xs font-bold">Score: {submission.result.score} / {submission.result.total}</p>
                <p className="text-[.68rem] text-slate-600">Review to see correct answers</p>
              </div>
            </div>}
            <Action to={`${path}/practice`} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-violet-700 px-3 text-xs font-bold text-white shadow-sm hover:bg-violet-800">
              <ChartNoAxesCombined size={16} aria-hidden="true" /> View Results <ArrowRight size={15} aria-hidden="true" />
            </Action>
            {remarks}
          </div> : isPractice ? <div className="student-panel space-y-2">
            {!submission && <p className="text-xs text-secondary">Switching tabs during the test will submit your answers automatically.</p>}
            <Action to={`${path}/practice`}>
              {submission ? 'View results' : 'Start practice test'}
            </Action>
            {remarks}
          </div> : submission?.file ? <div className="rounded-xl border border-border bg-white p-2.5 shadow-sm">
            <button type="button" aria-haspopup="dialog" onClick={() => setPreview(true)}
              className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-lg text-left">
              <FileTypeIcon file={submission.file} />
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold wrap-anywhere">{submission.file.name}</span>
                <span className="mt-0.5 block text-[.68rem] text-secondary"><HomeworkFileDescription file={submission.file} /></span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-blue-800">View <ChevronRight size={16} aria-hidden="true" /></span>
            </button>
            {remarks && <div className="mt-2 border-t border-slate-200 pt-2">{remarks}</div>}
          </div> : submission ? remarks : <HomeworkUpload path={`${path}/submission`} onUploaded={onSubmitted} compact />}
        </section>
      </div>
    </div>
    {preview && <HomeworkFileViewer file={submission.file} path={`${path}/submission/file`} onClose={() => setPreview(false)} />}
  </dialog>
}

export default function StudentHomework({ resource, initialFilter = 'All', submittedOnly = false }) {
  const [filter, setFilter] = useState(submittedOnly ? 'Submitted' : initialFilter)
  const [selected, setSelected] = useState(null)
  const today = homeworkToday()
  const assignments = (resource.data?.homework ?? []).filter(({ type }) => type !== 'class-test')
  const visible = assignments.filter((assignment) => {
    if (filter === 'All') return true
    if (filter === 'Submitted') return Boolean(assignment.submission)
    return homeworkStatus(assignment, today) === filter
  })

  return <section aria-labelledby={submittedOnly ? 'student-submissions-title' : 'student-homework-title'} className="space-y-3 pt-2">
    {resource.data && <div className="student-summary-hero student-tone-blue min-h-28">
      <ClipboardList className="student-summary-art" aria-hidden="true" strokeWidth={1.25} />
      <span className="student-more-icon shrink-0">
        <svg className="size-7" viewBox="0 0 24 24" fill="white" aria-hidden="true">
          <path fillRule="evenodd" d="M9 4a3 3 0 0 1 6 0h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h3Zm2 0a1 1 0 1 0 2 0 1 1 0 0 0-2 0Zm-3 6v2h8v-2H8Zm0 5v2h8v-2H8Z" />
        </svg>
      </span>
      <div className="relative min-w-0">
        <h2 className="text-sm font-semibold text-blue-50">{submittedOnly ? 'Submitted assignments' : 'Total assignments'}</h2>
        <p className="text-3xl leading-tight font-bold tabular-nums">{submittedOnly ? visible.length : assignments.length}</p>
      </div>
    </div>}
    {!submittedOnly && <div role="group" aria-label="Filter homework by status" className="student-status-filters"
      style={{ '--student-filter-index': filters.indexOf(filter), '--student-filter-count': filters.length }}>
      {filters.map((label) => <button type="button" key={label} aria-pressed={filter === label} onClick={() => setFilter(label)}>
        {label}
      </button>)}
    </div>}
    <Resource resource={resource}>
      {visible.length ? <ul className="space-y-2.5">
        {visible.map((assignment) => {
          const status = homeworkStatus(assignment, today)
          return <li key={assignment._id}>
            <button type="button" aria-haspopup="dialog" onClick={() => setSelected(assignment)}
              className="flex min-h-18 w-full cursor-pointer items-center justify-between gap-2 rounded-2xl border border-blue-100 border-l-4 border-l-blue-700 bg-white px-3 py-2.5 text-left shadow-sm transition-colors hover:bg-blue-50/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
              <AssignmentSummary assignment={assignment} status={status} />
              <span className="flex max-w-[45%] shrink-0 items-center gap-1">
                <AssignmentStatus status={status} />
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-blue-100 text-blue-800"><ChevronRight size={15} aria-hidden="true" /></span>
              </span>
            </button>
          </li>
        })}
      </ul> : <div className="student-panel grid justify-items-center gap-2 py-6 text-center text-sm text-secondary">
        <span className="grid size-10 place-items-center rounded-xl bg-blue-50 text-blue-700"><ClipboardList size={23} aria-hidden="true" /></span>
        <p>{filter === 'All' ? 'No homework assigned yet.'
          : filter === 'Submitted' ? 'No homework submitted yet.' : `No ${filter.toLowerCase()} homework.`}</p>
      </div>}
    </Resource>
    {selected && <HomeworkDetails assignment={selected} status={homeworkStatus(selected, today)} onBack={() => setSelected(null)}
      onSubmitted={(submission) => {
        setSelected((assignment) => assignment && { ...assignment, submission })
        resource.retry()
      }} />}
  </section>
}
