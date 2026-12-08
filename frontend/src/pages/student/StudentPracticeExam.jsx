import { ArrowLeft, ArrowRight, Check, CheckCircle2, ClipboardList } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Action, Resource } from '../../components/admin/ui.jsx'
import { questionLabels } from '../../components/common/classTest.js'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'

const optionLabels = ['A.', 'B.', 'C.', 'D.']

function answerLabel(question, answer) {
  if (answer == null) return 'No answer'
  if (!question.options) return answer
  const label = (choice) => `${optionLabels[choice]} ${question.options[choice]}`
  return Array.isArray(answer) ? answer.map(label).join(', ') : label(answer)
}

function ExamResult({ result, questions, backTo, backLabel, showReview }) {
  const heading = useRef(null)
  useEffect(() => { heading.current?.focus() }, [])
  const reviewById = new Map((result.review ?? []).map((item) => [item.questionId, item]))

  return <div className="mx-auto max-w-3xl space-y-5">
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8" aria-live="polite">
      <CheckCircle2 size={36} className="mx-auto text-emerald-700" aria-hidden="true" />
      <div>
        <h2 ref={heading} tabIndex={-1} className="text-xl font-bold">
          {result.autoSubmitted ? 'Auto submitted' : 'Exam submitted'}
        </h2>
        <p className="mt-2 text-sm font-semibold text-slate-600">{result.pendingGrading ? 'Score so far' : 'Your score'}</p>
        <p className="mt-1 text-4xl font-bold tabular-nums text-blue-900">{result.score} / {result.total}</p>
        {result.pendingGrading > 0 && <p className="mt-1 text-sm text-slate-600">Written answers are awaiting marks.</p>}
      </div>
      <dl className="mx-auto grid max-w-md grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-sm">
        <div><dt className="text-slate-600">Answered</dt><dd className="font-bold">{result.answered}</dd></div>
        <div><dt className="text-slate-600">Unanswered</dt><dd className="font-bold">{questions.length - result.answered}</dd></div>
      </dl>
      <Action to={backTo}>{backLabel}</Action>
    </section>
    {showReview && reviewById.size > 0 && <section aria-labelledby="exam-review-title" className="space-y-3">
      <h2 id="exam-review-title" className="px-1 text-lg font-bold">Answer review</h2>
      {questions.map((question, index) => {
        const review = reviewById.get(question._id)
        if (!review) return null
        const status = review.earned === null ? 'Awaiting marks' : question.points !== undefined
          ? `${review.earned} / ${question.points} points` : review.correct ? 'Correct' : review.answer === null ? 'Unanswered' : 'Incorrect'
        const badge = review.correct ? 'bg-emerald-100 text-emerald-800'
          : review.answer === null ? 'bg-slate-100 text-slate-700' : 'bg-red-100 text-red-800'
        return <article key={question._id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h3 className="min-w-0 font-bold whitespace-pre-wrap wrap-anywhere">Q{index + 1}. {question.prompt}</h3>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${badge}`}>{status}</span>
          </div>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div className="min-w-0 rounded-lg bg-slate-50 p-2.5">
              <dt className="text-xs font-semibold text-slate-600">Your answer</dt>
              <dd className="mt-1 wrap-anywhere">{answerLabel(question, review.answer)}</dd>
            </div>
            {review.correctAnswer != null && <div className="min-w-0 rounded-lg bg-emerald-50 p-2.5 text-emerald-900">
              <dt className="flex items-center gap-1 text-xs font-semibold"><Check size={15} aria-hidden="true" /> Correct answer</dt>
              <dd className="mt-1 font-semibold wrap-anywhere">{answerLabel(question, review.correctAnswer)}</dd>
            </div>}
          </dl>
        </article>
      })}
    </section>}
  </div>
}

function ExamAttempt({ exam, endpoint, backTo, backLabel, isHomework, onReload }) {
  const [current, setCurrent] = useState(0)
  const [answers, setAnswers] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(exam.result ?? null)
  const [autoSubmitting, setAutoSubmitting] = useState(false)
  const [deadline] = useState(() => exam.endsAt ? Date.now() + exam.endsAt - exam.serverNow : null)
  const [seconds, setSeconds] = useState(() => deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : null)
  const inFlight = useRef(false)
  const automaticAttempt = useRef(null)
  const questionHeading = useRef(null)
  const question = exam.questions[current]
  const validAnswers = Object.fromEntries(Object.entries(answers).filter(([, answer]) => {
    if (Array.isArray(answer)) return answer.length > 0
    return typeof answer !== 'string' || answer.trim()
  }))
  const answered = Object.keys(validAnswers).length
  const total = exam.questions.length

  function goToQuestion(index) {
    setCurrent(index)
    questionHeading.current?.focus()
  }

  function chooseAnswer(answer) {
    setAnswers((currentAnswers) => ({ ...currentAnswers, [question._id]: answer }))
  }

  async function submit(automatic = false) {
    if (inFlight.current || result) return
    const autoSubmitted = isHomework && (automatic || Boolean(automaticAttempt.current))
    if (autoSubmitted) {
      automaticAttempt.current ??= validAnswers
      setAutoSubmitting(true)
    } else {
      const remaining = total - answered
      const confirmation = remaining === 0 ? 'Submit your exam?'
        : `Submit your exam with ${remaining} unanswered ${remaining === 1 ? 'question' : 'questions'}?`
      if (!window.confirm(confirmation)) return
    }

    inFlight.current = true
    setSubmitting(true)
    setError(null)
    try {
      setResult(await request(endpoint, {
        method: 'post',
        ...(autoSubmitted && !deadline && { adapter: 'fetch', fetchOptions: { keepalive: true } }),
        data: {
          answers: automaticAttempt.current ?? validAnswers,
          revision: exam.revision,
          ...(isHomework && { autoSubmitted }),
        },
      }))
      window.scrollTo(0, 0)
    } catch (reason) {
      setError(reason)
    } finally {
      inFlight.current = false
      setSubmitting(false)
    }
  }

  const onVisibilityChange = useEffectEvent(() => {
    if (document.hidden || automaticAttempt.current) void submit(true)
  })
  useEffect(() => {
    if (!isHomework || deadline || result) return
    const handleVisibilityChange = () => onVisibilityChange()
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [isHomework, deadline, result])
  const submitTimed = useEffectEvent(() => { void submit(true) })
  useEffect(() => {
    if (!deadline || result) return
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
      setSeconds(remaining)
      if (remaining === 0) {
        window.clearInterval(timer)
        submitTimed()
      }
    }, 250)
    return () => window.clearInterval(timer)
  }, [deadline, result])

  if (result) return <ExamResult result={result} questions={exam.questions}
    backTo={backTo} backLabel={backLabel} showReview={!exam.endsAt} />

  return <div className="space-y-4 select-none" onCopy={(event) => event.preventDefault()}
    onContextMenu={(event) => event.preventDefault()} onDragStart={(event) => event.preventDefault()}>
    <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4">
      <div className="min-w-0">
        <h2 className="text-xl font-bold wrap-anywhere">{exam.title}</h2>
        <p className="mt-1 text-sm font-medium text-blue-900">{answered} of {total} answered</p>
        {isHomework && !deadline && <p className="mt-1 text-sm text-blue-900">Switching tabs submits your current answers automatically.</p>}
      </div>
      {seconds !== null && <p role="timer" aria-label="Time remaining"
        className="rounded-xl bg-white px-3 py-2 font-bold tabular-nums text-blue-950">
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')} remaining
      </p>}
      <Link to={backTo} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-blue-900 hover:underline"
        onClick={(event) => {
          if (submitting || (answered > 0 && !window.confirm('Leave this exam and discard your answers?'))) event.preventDefault()
        }}>
        <ArrowLeft size={17} aria-hidden="true" /> Exit exam
      </Link>
    </div>
    {exam.instructions && <section aria-label="Test instructions" className="rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="text-sm font-bold">Instructions</h3>
      <p className="mt-1 text-sm whitespace-pre-wrap wrap-anywhere">{exam.instructions}</p>
    </section>}
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
      <section aria-labelledby="practice-question-title" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <h3 ref={questionHeading} id="practice-question-title" tabIndex={-1} className="font-bold text-blue-900">
            Question {current + 1} of {total}
          </h3>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
            {questionLabels[question.type]}{question.points !== undefined && ` · ${question.points} pts`}
          </span>
        </div>
        <fieldset key={question._id} disabled={submitting || autoSubmitting || seconds === 0} className="mt-4 space-y-2">
          <legend className="mb-3 text-base font-semibold whitespace-pre-wrap wrap-anywhere">{question.prompt}</legend>
          {question.options?.length ? question.options.map((option, index) => {
            const multiple = question.type === 'multiple'
            const choices = multiple ? answers[question._id] ?? [] : null
            const selected = multiple ? choices.includes(index) : answers[question._id] === index
            return <label key={index}
            className={`flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-sm ${selected
              ? 'border-blue-500 bg-blue-50 text-blue-950' : 'border-slate-200 hover:bg-slate-50'}`}>
            <input type={multiple ? 'checkbox' : 'radio'} name={question._id} checked={selected}
              onChange={() => chooseAnswer(multiple ? selected ? choices.filter((choice) => choice !== index) : [...choices, index] : index)}
              className="shrink-0 accent-blue-700" />
            <span className="shrink-0 font-bold">{optionLabels[index]}</span>
            <span className="min-w-0 wrap-anywhere">{option}</span>
          </label>
          }) : question.type === 'long' ? <textarea aria-label="Your answer" rows={6} maxLength={3000}
            value={answers[question._id] ?? ''} onChange={(event) => chooseAnswer(event.target.value)}
            className="w-full rounded-xl border border-slate-300 p-3 text-base select-text" />
          : <input type="text" aria-label="Your answer" autoComplete="off" spellCheck={false} maxLength={question.type === 'short' ? 500 : 250}
            value={answers[question._id] ?? ''} onChange={(event) => chooseAnswer(event.target.value)}
            className="min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base select-text focus-visible:outline-2 focus-visible:outline-blue-600" />}
        </fieldset>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
          <Action quiet disabled={current === 0 || submitting} onClick={() => goToQuestion(current - 1)}>
            <ArrowLeft size={16} aria-hidden="true" /> Previous
          </Action>
          <Action quiet disabled={current === total - 1 || submitting} onClick={() => goToQuestion(current + 1)}>
            Next <ArrowRight size={16} aria-hidden="true" />
          </Action>
        </div>
      </section>
      <aside className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <h3 className="font-bold">Questions</h3>
        <nav aria-label="Question navigation" className="grid grid-cols-5 gap-1.5 sm:gap-2">
          {exam.questions.map((item, index) => {
            const filled = Object.hasOwn(validAnswers, item._id)
            return <button key={item._id} type="button" disabled={submitting} aria-current={index === current ? 'step' : undefined}
              aria-label={`Question ${index + 1}, ${filled ? 'answered' : 'unanswered'}`} onClick={() => goToQuestion(index)}
              className={`grid min-h-11 place-items-center rounded-lg border text-sm font-bold tabular-nums ${filled
                ? 'border-emerald-200 bg-emerald-100 text-emerald-900' : 'border-slate-200 bg-slate-50 text-slate-700'} ${index === current
                ? 'ring-2 ring-blue-700 ring-inset' : ''}`}>
              {index + 1}
            </button>
          })}
        </nav>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium text-slate-600">
          <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-3 rounded-sm border border-emerald-200 bg-emerald-100" /> Answered</span>
          <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-3 rounded-sm border border-slate-200 bg-slate-50" /> Unanswered</span>
        </div>
        {error && <p role="alert" className="text-sm text-red-700">{error.message}</p>}
        {error?.status === 409
          ? <Action quiet onClick={onReload}>Reload exam</Action>
          : <PrimaryButton loading={submitting} loadingLabel="Submitting…" onClick={() => submit()}>
            {autoSubmitting ? 'Retry submission' : 'Submit exam'}
          </PrimaryButton>}
      </aside>
    </div>
  </div>
}

export default function StudentPracticeExam({ classTest = false }) {
  const { lessonId, homeworkId } = useParams()
  const [query] = useSearchParams()
  const fromHome = query.get('from') === 'home'
  const fromScores = classTest && query.get('from') === 'scores'
  const returnView = query.get('from') === 'learn' ? 'learn' : 'classes'
  const backTo = fromScores ? '/student?view=scores' : classTest || fromHome
    ? '/student' : `/student?view=${homeworkId ? 'homework' : returnView}`
  const backLabel = fromScores ? 'Back to exam scores' : classTest || fromHome
    ? 'Back to dashboard' : homeworkId ? 'Back to homework' : 'Back to lessons'
  const endpoint = homeworkId ? `/student/homework/${homeworkId}/practice` : `/student/lesson-plans/${lessonId}/practice`
  const exam = useResource(endpoint)

  return <div className="min-h-dvh bg-slate-100 text-slate-950">
    <header className="bg-slate-950 text-white">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-6">
        <span className="grid size-10 place-items-center rounded-xl bg-blue-800"><ClipboardList size={22} aria-hidden="true" /></span>
        <h1 className="text-lg font-bold">{classTest || exam.data?.endsAt ? 'Class test' : homeworkId ? 'Practice homework' : 'Practice exam'}</h1>
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
      {exam.error && <Link className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-blue-900 hover:underline"
        to={backTo}><ArrowLeft size={17} aria-hidden="true" /> {backLabel}</Link>}
      <Resource resource={exam}>
        {exam.data && <ExamAttempt key={`${endpoint}/${exam.data.revision}`} exam={exam.data}
          endpoint={endpoint} backTo={backTo} backLabel={backLabel} isHomework={Boolean(homeworkId)} onReload={exam.retry} />}
      </Resource>
    </main>
  </div>
}
