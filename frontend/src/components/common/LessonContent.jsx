import { Check, CirclePlay, Download, ExternalLink, Eye, FolderOpen, ListChecks } from 'lucide-react'
import { useId, useState } from 'react'
import { Action } from '../admin/ui.jsx'
import { HomeworkFileViewer } from './HomeworkFiles.jsx'
import FileTypeIcon from './FileTypeIcon.jsx'
import api from '../../services/api.js'

function StudyMaterial({ file, endpoint }) {
  const [previewing, setPreviewing] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')
  const path = `${endpoint}/${file._id}`

  async function download() {
    setDownloading(true)
    setError('')
    try {
      const { data } = await api.get(path, { responseType: 'blob', timeout: 45000 })
      const url = URL.createObjectURL(data)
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

  return <li className="rounded-xl border border-border bg-white p-2">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => setPreviewing(true)} aria-haspopup="dialog" aria-label={`Preview ${file.name}`}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left text-sm text-primary-dark hover:bg-primary-light">
        <FileTypeIcon file={file} />
        <span className="min-w-0 flex-1 font-semibold wrap-anywhere">{file.name}</span>
        <Eye size={18} className="shrink-0" aria-hidden="true" />
        <span className="hidden text-xs font-semibold sm:inline">Preview</span>
      </button>
      <button type="button" onClick={download} disabled={downloading} aria-label={`Download ${file.name}`}
        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-border px-2 text-sm font-semibold text-primary-dark hover:bg-primary-light disabled:opacity-60">
        <Download size={16} aria-hidden="true" />
        {downloading ? 'Downloading…' : 'Download'}
      </button>
    </div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {previewing && <HomeworkFileViewer file={file} path={path} onClose={() => setPreviewing(false)} />}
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

function PracticeQuestion({ question, number }) {
  const group = useId()
  const [answer, setAnswer] = useState('')
  const [checked, setChecked] = useState(false)
  const multipleChoice = question.type === 'mcq'
  const normalize = (value) => value.trim().replace(/\s+/g, ' ').toLowerCase()
  const correct = multipleChoice ? answer === String(question.correctOption) : normalize(answer) === normalize(question.answer)

  function changeAnswer(event) {
    setAnswer(event.target.value)
    setChecked(false)
  }

  return <fieldset className="space-y-2 rounded-lg border border-border p-2">
    <legend className="px-1 font-bold whitespace-pre-wrap wrap-anywhere">Q{number}. {question.prompt}</legend>
    {multipleChoice ? question.options.map((option, index) => <label key={index} className="flex min-h-9 items-center gap-2">
      <input type="radio" name={group} value={index} checked={answer === String(index)} onChange={changeAnswer} />
      <span className="shrink-0 font-semibold">{optionLabels[index]}</span>
      <span className="min-w-0 wrap-anywhere">{option}</span>
    </label>) : <input type="text" aria-label="Your answer" value={answer} onChange={changeAnswer}
      className="min-h-11 w-full rounded-lg border border-border bg-white px-3" />}
    <Action quiet disabled={!answer.trim()} onClick={() => setChecked(true)}>Check answer</Action>
    {checked && <p role="status" className={correct ? 'text-green-800' : 'text-red-700'}>
      {correct ? 'Correct!' : 'Try again.'}
    </p>}
  </fieldset>
}

function ContentHeading({ icon: Icon, inline, children }) {
  return <h3 className={inline ? 'flex items-center gap-2.5 text-base font-bold' : 'font-semibold'}>
    {inline && <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-light text-primary-dark">
      <Icon size={18} aria-hidden="true" />
    </span>}
    {children}
  </h3>
}

export default function LessonContent({ plan, materialEndpoint, inline = false, showAnswers = false }) {
  const { materials = [], videos = [], questions = [] } = plan
  const [expanded, setExpanded] = useState(false)
  if (!materials.length && !videos.length && !questions.length) return null

  const sectionClass = inline ? 'space-y-4 rounded-2xl border border-border bg-white p-4 sm:p-5' : 'space-y-2'
  const Question = showAnswers ? PracticeAnswer : PracticeQuestion
  const sections = <>
    {materials.length > 0 && <section className={sectionClass}>
      <ContentHeading icon={FolderOpen} inline={inline}>Study materials</ContentHeading>
      <ul className="space-y-2">{materials.map((file) => <StudyMaterial key={file._id} file={file} endpoint={materialEndpoint} />)}</ul>
    </section>}
    {videos.length > 0 && <section className={sectionClass}>
      <ContentHeading icon={CirclePlay} inline={inline}>Video lectures</ContentHeading>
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
    {questions.length > 0 && <section className={sectionClass}>
      <ContentHeading icon={ListChecks} inline={inline}>Practice questions</ContentHeading>
      {questions.map((question, index) => <Question key={question._id} question={question} number={index + 1} />)}
    </section>}
  </>

  if (inline) return sections
  return <details open={expanded} className="mt-2 rounded-lg border border-border p-2 text-sm"
    onToggle={(event) => setExpanded(event.currentTarget.open)}>
    <summary className="cursor-pointer font-semibold text-primary-dark">Lesson materials and practice</summary>
    <div className="mt-2 space-y-4">{sections}</div>
  </details>
}
