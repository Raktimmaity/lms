import { ArrowRight, Check, CirclePlay, ClipboardList, Download, ExternalLink, Eye, FolderOpen, ListChecks } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Action } from '../admin/ui.jsx'
import { HomeworkFileViewer } from './HomeworkFiles.jsx'
import FileTypeIcon from './FileTypeIcon.jsx'
import { readPreviewFile } from '../../services/api.js'

function StudyMaterial({ file, endpoint, compact, showDownload, preload }) {
  const [previewing, setPreviewing] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const path = `${endpoint}/${file._id}`

  const prepared = useRef(null)
  useEffect(() => {
    if (!preload) return
    const pending = readPreviewFile(path)
    prepared.current = { path, pending }
    pending.catch(() => {
      if (prepared.current?.pending === pending) prepared.current = null
    })
    return () => { prepared.current = null }
  }, [path, preload])

  const loadFile = useCallback(() => {
    return prepared.current?.path === path ? prepared.current.pending : readPreviewFile(path)
  }, [path])

  async function download() {
    setDownloading(true)
    setError('')
    try {
      const { data, type } = await loadFile()
      const url = URL.createObjectURL(new Blob([data], { type }))
      const link = document.createElement('a')
      link.href = url
      link.download = file.name
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      setError(error.message)
    } finally {
      setDownloading(false)
    }
  }

  return <li className={compact ? 'rounded-lg border border-border bg-slate-50 p-1.5' : 'rounded-xl border border-border bg-white p-2'}>
    <div className={`flex flex-wrap items-center ${compact ? 'gap-1' : 'gap-2'}`}>
      <button type="button" onClick={() => setPreviewing(true)} aria-haspopup="dialog" aria-label={`Preview ${file.name}`}
        className={`flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left hover:bg-primary-light ${compact ? 'text-xs text-heading' : 'text-sm text-primary-dark'}`}>
        <FileTypeIcon file={file} />
        <span className="min-w-0 flex-1 font-semibold wrap-anywhere">{file.name}</span>
        <Eye size={compact ? 15 : 18} className="shrink-0 text-primary-dark" aria-hidden="true" />
        <span className={compact ? 'hidden text-xs font-semibold text-primary-dark min-[420px]:inline' : 'hidden text-xs font-semibold sm:inline'}>Preview</span>
      </button>
      {showDownload && <button type="button" onClick={download} disabled={downloading} aria-label={`Download ${file.name}`}
        className={compact
          ? 'inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg bg-blue-700 px-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60'
          : 'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border px-2 text-sm font-semibold text-primary-dark hover:bg-primary-light disabled:opacity-60'}>
        <Download size={16} aria-hidden="true" />
        {downloading ? 'Downloading…' : 'Download'}
      </button>}
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {previewing && <HomeworkFileViewer file={file} path={path} loadFile={preload ? loadFile : undefined} onClose={() => setPreviewing(false)} />}
  </li>
}

const optionLabels = ['A.', 'B.', 'C.', 'D.']

function PracticeAnswer({ question, number }) {
  return <article className="space-y-3 rounded-xl border border-border bg-background/70 p-3 sm:p-4">
    <h4 className="flex items-start gap-2.5 text-sm font-bold whitespace-pre-wrap wrap-anywhere sm:text-base">
      <span className="shrink-0 text-primary-dark">Q{number}.</span>
      <span className="min-w-0">{question.prompt}</span>
    </h4>
    {question.type === 'mcq' ? <ul className="grid gap-2 sm:grid-cols-2">
      {question.options.map((option, index) => {
        const correct = index === question.correctOption
        return <li key={index} className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-sm ${correct
          ? 'border-green-200 bg-green-50 text-green-800' : 'border-border bg-white'}`}>
          <span className="shrink-0 font-semibold">{optionLabels[index]}</span>
          <span className="min-w-0 wrap-anywhere">{option}</span>
          {correct && <span className="shrink-0 text-green-700">
            <Check size={18} strokeWidth={3} aria-hidden="true" />
            <span className="sr-only">Correct answer</span>
          </span>}
        </li>
      })}
    </ul> : <p className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 px-2.5 py-2 text-sm font-medium">
      <span className="min-w-0 wrap-anywhere">Correct answer: <span className="text-green-800">{question.answer}</span></span>
      <Check size={18} strokeWidth={3} className="shrink-0 text-green-700" aria-hidden="true" />
    </p>}
  </article>
}

function ContentHeading({ icon: Icon, inline, compact, children }) {
  return <h3 className={compact ? 'flex items-center gap-2 text-sm font-bold' : inline ? 'flex items-center gap-2.5 text-base font-bold' : 'font-semibold'}>
    {inline && <span className={`grid shrink-0 place-items-center ${compact ? 'size-8 rounded-full bg-blue-800 text-white' : 'size-9 rounded-xl bg-primary-light text-primary-dark'}`}>
      <Icon size={compact ? 17 : 18} aria-hidden="true" />
    </span>}
    {children}
  </h3>
}

export default function LessonContent({ plan, materialEndpoint, practicePath, inline = false, showAnswers = false, compact = false, showDownload = true, sectionRefs }) {
  const { materials = [], videos = [], questions = [] } = plan
  const [expanded, setExpanded] = useState(false)
  const firstPdf = (inline || expanded) && materials.find((file) => file.format === 'pdf')
  useEffect(() => {
    if (firstPdf) void import('./PdfHomeworkPreview.jsx').catch(() => {})
  }, [firstPdf])
  const showPracticeAnswers = showAnswers && questions.length > 0
  const questionCount = plan.practiceQuestionCount ?? questions.length
  const canStartPractice = Boolean(practicePath && questionCount > 0)
  if (!materials.length && !videos.length && !showPracticeAnswers && !canStartPractice) return null

  const sectionClass = compact ? 'space-y-2 rounded-2xl border border-border bg-white p-3 shadow-sm'
    : inline ? 'space-y-4 rounded-2xl border border-border bg-white p-4 sm:p-5' : 'space-y-2'
  function sectionProps(key) {
    if (!sectionRefs) return { className: sectionClass }
    return {
      ref: (element) => { sectionRefs.current[key] = element },
      tabIndex: -1,
      className: `${sectionClass} scroll-mt-[calc(5rem+env(safe-area-inset-top))] shadow-sm focus-visible:outline-primary`,
    }
  }
  const sections = <>
    {materials.length > 0 && <section {...sectionProps('materials')}>
      <ContentHeading icon={FolderOpen} inline={inline} compact={compact}>Study materials
        {compact && <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[.65rem] font-medium text-slate-600">
          {materials.length} {materials.length === 1 ? 'file' : 'files'}
        </span>}
      </ContentHeading>
      <ul className="space-y-2">{materials.map((file) => <StudyMaterial preload={file === firstPdf} key={file._id} file={file} endpoint={materialEndpoint} compact={compact} showDownload={showDownload} />)}</ul>
    </section>}
    {videos.length > 0 && <section {...sectionProps('videos')}>
      <ContentHeading icon={CirclePlay} inline={inline} compact={compact}>Video lectures</ContentHeading>
      {videos.map(({ _id, title, videoId }) => <div key={_id} className={inline ? 'overflow-hidden rounded-xl border border-border' : 'space-y-2'}>
        <div className={inline ? 'flex flex-wrap items-center justify-between gap-x-3 gap-y-1 bg-background px-3 py-2.5' : 'space-y-1'}>
          <h4 className="min-w-0 font-semibold wrap-anywhere">{title}</h4>
          <a className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-dark underline-offset-2 hover:underline"
            href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noreferrer">
            Watch on YouTube <ExternalLink size={13} aria-hidden="true" />
          </a>
        </div>
        {(inline || expanded) && <iframe title={title} src={`https://www.youtube-nocookie.com/embed/${videoId}`}
          className={`block aspect-video w-full bg-slate-950 ${inline ? '' : 'rounded-lg'}`} loading="lazy" allowFullScreen />}
      </div>)}
    </section>}
    {showPracticeAnswers && <section {...sectionProps('questions')}>
      <ContentHeading icon={ListChecks} inline={inline}>Practice questions</ContentHeading>
      {questions.map((question, index) => <PracticeAnswer key={question._id} question={question} number={index + 1} />)}
    </section>}
    {canStartPractice && <section className={compact ? 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 rounded-2xl border border-border bg-white p-3 shadow-sm' : sectionClass}>
      <ContentHeading icon={ListChecks} inline={inline} compact={compact}>{compact ? 'Practice' : 'Practice exam'}</ContentHeading>
      <div className={compact ? 'contents' : 'flex flex-wrap items-center justify-between gap-2'}>
        <p className={compact ? 'col-start-1 row-start-2 flex items-center gap-1.5 text-xs text-secondary' : 'text-sm text-secondary'}>
          {compact && <ClipboardList size={14} className="shrink-0 text-blue-800" aria-hidden="true" />}
          <span>{questionCount} {questionCount === 1 ? 'question' : 'questions'}</span>
        </p>
        <Action to={practicePath} {...(compact ? {
          className: 'col-start-2 row-span-2 row-start-1 inline-flex min-h-9 items-center gap-1.5 self-center rounded-lg bg-linear-to-r from-blue-700 to-violet-700 px-3 text-xs font-semibold text-white shadow-sm',
        } : {})}>Start Now <ArrowRight size={16} aria-hidden="true" /></Action>
      </div>
    </section>}
  </>

  if (inline) return sections
  return <details open={expanded} className="mt-2 rounded-lg border border-border p-2 text-sm"
    onToggle={(event) => setExpanded(event.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold text-primary-dark">Lesson materials and practice</summary>
    <div className="mt-2 space-y-4">{sections}</div>
  </details>
}
