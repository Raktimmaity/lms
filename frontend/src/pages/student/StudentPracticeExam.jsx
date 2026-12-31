import { createPortal } from 'react-dom'
import './classTestAttempt.css'
import { ArrowLeft, ArrowRight, Award, LayoutGrid, Send, Check, CheckCircle2, CalendarDays, Circle, CircleDot, ClipboardList, Clock3, Info, Trophy, X, Zap } from 'lucide-react'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Action, Resource } from '../../components/admin/ui.jsx'
import TestSectionHeading from '../../components/common/TestSectionHeading.jsx'
import { questionLabels, sectionLayout } from '../../components/common/classTest.js'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { profileInitials } from '../../components/common/profileInitials.js'
import { useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'

const optionLabels = ['A.', 'B.', 'C.', 'D.']

function answerLabel(question, answer) {
  if (answer == null) return 'No answer'
  if (!question.options) return answer
  const label = (choice) => `${optionLabels[choice]} ${question.options[choice]}`
  return Array.isArray(answer) ? answer.map(label).join(', ') : label(answer)
}

const practiceReviewTones = {
  correct: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  incorrect: 'border-rose-200 bg-rose-50 text-rose-900',
  neutral: 'border-slate-200 bg-slate-50 text-slate-700',
}

const practiceReviewBadges = {
  correct: 'bg-emerald-700 text-white',
  incorrect: 'bg-rose-800 text-white',
  neutral: 'bg-slate-100 text-slate-700',
}

function PracticeAnswerCard({ question, review, number }) {
  const answered = review.answer != null
  const answerTone = review.correct ? 'correct' : answered ? 'incorrect' : 'neutral'
  const status = review.correct ? 'Correct' : answered ? 'Incorrect' : 'Unanswered'
  return <article className="space-y-2.5 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-[0_3px_10px_#0f172a08]">
    <div className="flex flex-wrap items-start justify-between gap-1.5">
      <h3 className="flex min-w-0 flex-1 items-start gap-2 text-sm font-semibold whitespace-pre-wrap wrap-anywhere">
        <span className="shrink-0 rounded-full bg-indigo-900 px-2 py-0.5 text-[.68rem] font-semibold text-white">Q{number}</span>
        <span className="min-w-0">{question.prompt}</span>
      </h3>
      <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[.68rem] font-semibold ${practiceReviewBadges[answerTone]}`}>
        {review.correct ? <Check size={12} aria-hidden="true" /> : answered ? <X size={12} aria-hidden="true" /> : null} {status}
      </span>
    </div>
    {question.options?.length > 0 && <ul className="space-y-1.5" aria-label="Answer options">
      {question.options.map((option, index) => {
        const correct = index === review.correctAnswer
        const chosen = index === review.answer
        return <li key={index} className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs ${correct
          ? 'border-emerald-500 bg-white text-emerald-950' : chosen ? 'border-rose-500 bg-white text-rose-950' : 'border-transparent bg-slate-50 text-slate-700'}`}>
          {correct ? <CircleDot size={14} className="shrink-0 text-emerald-700" aria-hidden="true" />
            : <Circle size={14} className="shrink-0 text-slate-400" aria-hidden="true" />}
          <span className="min-w-0 flex-1 wrap-anywhere"><b>{optionLabels[index]}</b> {option}</span>
          {correct ? <span role="img" aria-label="Correct option" className="grid size-5 shrink-0 place-items-center rounded-full bg-emerald-600 text-white">
            <Check size={13} aria-hidden="true" />
          </span> : chosen ? <span role="img" aria-label="Your incorrect answer" className="grid size-5 shrink-0 place-items-center rounded-full bg-rose-800 text-white">
            <X size={13} aria-hidden="true" />
          </span> : null}
        </li>
      })}
    </ul>}
    <dl className="grid grid-cols-2 gap-2 text-xs">
      <div className={`min-w-0 rounded-lg border p-2 ${practiceReviewTones[answerTone]}`}>
        <dt className="text-[.68rem] font-medium">Your answer</dt>
        <dd className="mt-0.5 font-semibold wrap-anywhere">{answerLabel(question, review.answer)}</dd>
      </div>
      <div className={`min-w-0 rounded-lg border p-2 ${practiceReviewTones.correct}`}>
        <dt className="text-[.68rem] font-medium">Correct answer</dt>
        <dd className="mt-0.5 font-semibold wrap-anywhere">{answerLabel(question, review.correctAnswer)}</dd>
      </div>
    </dl>
    <p className="text-[.68rem] text-slate-600"><b>Status:</b> {review.correct ? 'Matched the correct answer' : answered ? 'Answer did not match' : 'No answer submitted'}</p>
  </article>
}

function HomeworkPracticeResult({ result, questions, backTo, backLabel }) {
  const [filter, setFilter] = useState('all')
  const heading = useRef(null)
  useEffect(() => { heading.current?.focus({ preventScroll: true }) }, [])

  const byQuestion = new Map((result.review ?? []).map((review) => [review.questionId, review]))
  const items = questions.map((question, index) => ({ question, number: index + 1, review: byQuestion.get(question._id) }))
    .filter(({ review }) => review)
  const correctCount = result.score
  const incorrectCount = Math.max(0, result.answered - correctCount)
  const unansweredCount = Math.max(0, result.total - result.answered)
  const filters = [
    { id: 'all', label: 'All', count: items.length },
    { id: 'correct', label: 'Correct', count: correctCount },
    { id: 'incorrect', label: 'Incorrect', count: incorrectCount },
    { id: 'unanswered', label: 'Unanswered', count: unansweredCount },
  ]
  const visible = items.filter(({ review }) => filter === 'all' || filter === (
    review.correct ? 'correct' : review.answer == null ? 'unanswered' : 'incorrect'
  ))

  return <div className="homework-practice-results mx-auto flex min-h-0 w-full max-w-xl flex-col gap-3">
    <section aria-labelledby="practice-score-title" className="shrink-0 space-y-2 rounded-2xl border border-blue-100 bg-white p-2.5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-linear-to-br from-blue-700 to-indigo-800 p-3 text-white sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15"><Trophy size={22} aria-hidden="true" /></span>
          <div className="min-w-0">
            <h2 ref={heading} id="practice-score-title" tabIndex={-1} className="font-bold focus:outline-none">Your score</h2>
            <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-blue-50">
              {result.autoSubmitted ? <Zap size={13} aria-hidden="true" /> : <Check size={13} aria-hidden="true" />}
              {result.autoSubmitted ? 'Automatically submitted' : 'Practice test submitted'}
            </p>
          </div>
        </div>
        <p className="text-3xl leading-none font-bold tabular-nums">{result.score}<span className="text-lg font-medium text-blue-100"> / {result.total}</span></p>
      </div>
      <dl className="grid grid-cols-3 gap-1.5 text-center text-xs font-medium">
        <div className="rounded-lg bg-emerald-50 px-1 py-1.5 text-emerald-900"><dt>Correct</dt><dd className="text-lg leading-tight font-bold tabular-nums">{correctCount}</dd></div>
        <div className="rounded-lg bg-rose-50 px-1 py-1.5 text-rose-900"><dt>Incorrect</dt><dd className="text-lg leading-tight font-bold tabular-nums">{incorrectCount}</dd></div>
        <div className="rounded-lg bg-slate-100 px-1 py-1.5 text-slate-700"><dt>Unanswered</dt><dd className="text-lg leading-tight font-bold tabular-nums">{unansweredCount}</dd></div>
      </dl>
      <Action to={backTo} className="flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-indigo-900 px-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-800">
        <ArrowLeft size={16} aria-hidden="true" /> {backLabel}
      </Action>
    </section>
    {items.length > 0 && <section aria-labelledby="homework-answer-review" className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="shrink-0 whitespace-nowrap">
          <h2 id="homework-answer-review" className="text-sm font-bold">Answer review</h2>
          <p className="mt-0.5 text-xs font-medium text-slate-600">{items.length} {items.length === 1 ? 'question' : 'questions'}</p>
        </div>
        <div className="flex min-w-0 flex-wrap justify-end gap-0.5" role="group" aria-label="Filter answers">
          {filters.map(({ id, label, count }) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}
            className="min-h-6 cursor-pointer rounded-full border border-slate-200 bg-white px-1.5 text-[.625rem] leading-tight font-semibold whitespace-nowrap text-slate-600 transition-colors hover:bg-slate-50 aria-pressed:border-blue-800 aria-pressed:bg-blue-800 aria-pressed:text-white">
            {label} ({count})
          </button>)}
        </div>
      </div>
      <div key={filter} className="min-h-0 flex-1 space-y-2 [@media(min-height:420px)]:overflow-y-auto [@media(min-height:420px)]:overscroll-contain"
        tabIndex={0} role="region" aria-label="Answer cards">
        {visible.map(({ question, review, number }) => <PracticeAnswerCard key={question._id} question={question} review={review} number={number} />)}
        {!visible.length && <p role="status" className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600">No {filter === 'all' ? '' : `${filter} `}questions to review.</p>}
      </div>
    </section>}
  </div>
}

function ExamResult({ result, questions, backTo, backLabel, showReview, onRetry }) {
  const heading = useRef(null)
  useEffect(() => { heading.current?.focus() }, [])
  const reviewById = new Map((result.review ?? []).map((item) => [item.questionId, item]))

  return <div className="mx-auto max-w-3xl space-y-5">
    <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8" aria-live="polite">
      <CheckCircle2 size={36} className="mx-auto text-emerald-700" aria-hidden="true" />
      <div>
        <h2 ref={heading} tabIndex={-1} className="text-xl font-bold">
          {result.absent ? 'Absent' : result.autoSubmitted ? 'Auto submitted' : 'Exam submitted'}
        </h2>
        <p className="mt-2 text-sm font-semibold text-slate-600">{result.pendingGrading ? 'Score so far' : 'Your score'}</p>
        <p className="mt-1 text-4xl font-bold tabular-nums text-blue-900">{result.score} / {result.total}</p>
        {result.absent && <p className="mt-1 text-sm text-slate-600">You did not start this test.</p>}
        {result.answersNotReceived && <p className="mt-1 text-sm text-slate-600">The server did not receive an answer submission before the deadline.</p>}
        {result.pendingGrading > 0 && <p className="mt-1 text-sm text-slate-600">Written answers are awaiting marks.</p>}
      </div>
      <dl className="mx-auto grid max-w-md grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-sm">
        <div><dt className="text-slate-600">Answered</dt><dd className="font-bold">{result.answered}</dd></div>
        <div><dt className="text-slate-600">Unanswered</dt><dd className="font-bold">{(result.questionCount ?? questions.length) - result.answered}</dd></div>
      </dl>
      <div className="flex flex-wrap justify-center gap-2">
        {onRetry && <Action onClick={onRetry}>Practice again</Action>}
        <Action quiet={Boolean(onRetry)} to={backTo}>{backLabel}</Action>
      </div>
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

const examTime = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })

const examDate = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata',
})

function TestInstructions({ text }) {
  const lines = text?.trim().split(/\r?\n/).filter(line => line.trim()) ?? []
  const numbered = lines.length > 1 && lines.every((line, i) =>
    Number(line.match(/^\s*(\d+)[.)]\s+/)?.[1]) === i + 1)
  return <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
    <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight">
      <ClipboardList size={20} className="text-indigo-600" aria-hidden="true" /> Test instructions
    </h2>
    {numbered ? <ol className="mt-2 divide-y divide-slate-100">
      {lines.map((line, index) => <li key={index} className="flex gap-3 py-3 text-[15px] leading-relaxed text-slate-700 last:pb-0">
        <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-full bg-indigo-50 text-xs font-bold text-indigo-800">{index + 1}</span>
        <span className="min-w-0 wrap-anywhere">{line.replace(/^\s*\d+[.)]\s+/, '')}</span>
      </li>)}
    </ol> : <p className="mt-3 text-[15px] leading-relaxed whitespace-pre-wrap text-slate-700 wrap-anywhere">
      {text?.trim() || 'Answer each question and review your answers before submitting. The test submits automatically when time runs out.'}
    </p>}
  </section>
}

function ClassTestStart({ headerSlot, exam, endpoint, backTo, backLabel, onReload }) {
  const storageKey = `lms:test:${exam.studentId}:${endpoint}`
  const [attempt, setAttempt] = useState(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey))
      if (saved?.key && saved.expiresAt > Date.now()) return saved
    } catch {
      // Storage can be disabled in a WebView.
    }
    return null
  })
  const [paper, setPaper] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const opening = useRef(null)
  const blocked = exam.started && !attempt
  useEffect(() => {
    function freezeOpening() {
      if (!opening.current) return
      opening.current.pending = true
      saveClassTestDraft(storageKey, opening.current)
    }
    function onVisibility() {
      if (document.hidden) freezeOpening()
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', freezeOpening)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', freezeOpening)
    }
  }, [storageKey])

  async function start() {
    if (opening.current || blocked) return
    setBusy(true)
    setError('')
    try {
      const session = attempt ? { ...attempt } : {
        key: Array.from(crypto.getRandomValues(new Uint8Array(12)), n => n.toString(16).padStart(2, '0')).join(''),
        answers: {}, expiresAt: exam.endsAt + 5000,
      }
      opening.current = session
      setAttempt({ ...session })
      saveClassTestDraft(storageKey, session)
      const data = await request(endpoint + '/start', { method: 'post', data: { attemptKey: session.key } })
      setAttempt({ ...session })
      setPaper(data)
      window.scrollTo(0, 0)
    } catch (reason) {
      if (opening.current) setAttempt({ ...opening.current })
      setError(reason.message)
    } finally {
      opening.current = null
      setBusy(false)
    }
  }

  if (paper) return <ExamAttempt headerSlot={headerSlot} exam={paper} endpoint={endpoint} backTo={backTo} backLabel={backLabel}
    isHomework isClassTest onReload={onReload} storageKey={storageKey} draft={attempt} />
  const startsAt = exam.endsAt - exam.durationMinutes * 60_000
  return <section className="test-start mx-auto flex w-full max-w-4xl flex-1 flex-col gap-4">
    <div className="grid items-start gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-6 md:pt-4">
      <div className="min-w-0 space-y-4">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="relative isolate overflow-hidden bg-linear-to-br from-indigo-700 to-violet-700 p-5 text-white">
            <Clock3 aria-hidden="true" size={144} strokeWidth={1} className="absolute -right-8 -bottom-10 -z-10 -rotate-12 opacity-10" />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
              <h2 className="flex items-center gap-1.5"><CalendarDays size={16} aria-hidden="true" /> {examDate.format(startsAt)}</h2>
              <span className="rounded-full bg-white/15 px-2.5 py-1">{exam.started ? 'In progress' : 'Open now'}</span>
            </div>
            <p className="mt-4 flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight tabular-nums">
              {examTime.format(startsAt)} <ArrowRight size={17} className="text-indigo-200" aria-label="to" /> {examTime.format(exam.endsAt)}
            </p>
            <p className="mt-1 text-xs text-indigo-100">India Standard Time</p>
          </div>
          <dl className="grid grid-cols-3 divide-x divide-slate-200 py-4 text-center">
            {[[exam.questionCount, 'Questions'], [exam.totalMarks, 'Marks'], [exam.durationMinutes, 'Minutes']].map(([value, label]) =>
              <div key={label} className="flex flex-col-reverse gap-0.5">
                <dt className="text-xs font-medium text-slate-600">{label}</dt>
                <dd className="text-xl font-bold tabular-nums">{value}</dd>
              </div>)}
          </dl>
        </section>
        <div className="flex gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
          <Info className="mt-0.5 shrink-0 text-amber-700" size={18} aria-hidden="true" />
          <div>
            <strong>One attempt only</strong>
            <p className="mt-0.5">{blocked ? 'You already started this test. Continue in the original tab.'
              : 'Switching tabs, minimizing the window, closing the tab, or running out of time submits your saved answers. Starting late won’t extend the test.'}</p>
          </div>
        </div>
      </div>
      <TestInstructions text={exam.instructions} />
    </div>
    <footer className="sticky bottom-0 z-10 -mx-4 mt-auto space-y-2 border-t border-slate-200 bg-white px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_#0f172a0a] sm:mx-0 sm:rounded-t-2xl sm:px-4">
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {!exam.started && <p className="text-center text-xs font-semibold text-indigo-800">You have 1 attempt. The {exam.durationMinutes}-minute timer starts when you begin.</p>}
      <div className={`grid gap-2 ${blocked ? 'grid-cols-1' : 'grid-cols-2'}`}>
        <Link to={backTo} className="flex min-h-13 items-center justify-center gap-1 rounded-xl border border-slate-300 px-1 text-center text-xs font-semibold text-blue-800 hover:bg-blue-50 sm:text-sm">
          <ArrowLeft size={16} className="hidden sm:block" aria-hidden="true" /> {backLabel}
        </Link>
        {!blocked && <PrimaryButton loading={busy} loadingLabel="Opening…" onClick={start}>
          {exam.started ? attempt?.pending ? 'Retry submission' : 'Continue attempt' : 'Start test'} <ArrowRight size={18} className="hidden sm:block" aria-hidden="true" />
        </PrimaryButton>}
      </div>
    </footer>
  </section>
}

function saveClassTestDraft(key, draft) {
  try {
    if (draft) sessionStorage.setItem(key, JSON.stringify(draft))
    else sessionStorage.removeItem(key)
  } catch { /* Keep the in-memory attempt usable when device storage is unavailable. */ }
}

function answeredQuestions(answers) {
  return Object.fromEntries(Object.entries(answers).filter(([, answer]) => {
    if (Array.isArray(answer)) return answer.length > 0
    return typeof answer !== 'string' || answer.trim()
  }))
}

function deadlinePassed(deadline) {
  return deadline !== null && Date.now() >= deadline
}

function ExamAttempt({ headerSlot, exam, endpoint, backTo, backLabel, isHomework, isClassTest, onReload, storageKey, draft }) {
  const [current, setCurrent] = useState(0)
  const [visited, setVisited] = useState(() => ({ ...draft?.visited, 0: true }))
  const [answers, setAnswers] = useState(draft?.answers ?? {})
  const latestAnswers = useRef(answers)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(exam.result ?? null)
  useEffect(() => {
    if (storageKey && result) saveClassTestDraft(storageKey, null)
  }, [storageKey, result])
  const [autoSubmitting, setAutoSubmitting] = useState(Boolean(draft?.pending))
  const [deadline] = useState(() => exam.endsAt ? Date.now() + exam.endsAt - exam.serverNow : null)
  const [seconds, setSeconds] = useState(() => deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : null)
  const inFlight = useRef(false)
  const automaticAttempt = useRef(draft?.pending ? answeredQuestions(draft.answers ?? {}) : null)
  const questionHeading = useRef(null)
  const previousQuestion = useRef(current)
  useLayoutEffect(() => {
    const previous = previousQuestion.current
    previousQuestion.current = current
    const section = questionHeading.current
    if (!isClassTest || !section || previous === current) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    section.focus({ preventScroll: true })
    const top = parseFloat(getComputedStyle(section).scrollMarginTop)
    if (section.getBoundingClientRect().top < top - 1) {
      section.scrollIntoView({ block: 'start', behavior: reduced ? 'instant' : 'smooth' })
    }
    if (reduced) return
    const animation = section.animate?.([
      { opacity: 0.35, transform: `translateX(${current > previous ? 10 : -10}px)` },
      { opacity: 1, transform: 'translateX(0)' },
    ], { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })
    return () => animation?.cancel()
  }, [current, isClassTest])
  const navigationHeading = useRef(null)
  const currentCard = useRef(null)
  useEffect(() => {
    const card = currentCard.current
    if (!card) return
    const row = card.parentElement
    if (isClassTest) {
      const top = card.getBoundingClientRect().top - row.getBoundingClientRect().top
      if (top < 0 || top + card.offsetHeight > row.clientHeight) {
        row.scrollTop += top - (row.clientHeight - card.offsetHeight) / 2
      }
      return
    }
    const offset = card.getBoundingClientRect().left - row.getBoundingClientRect().left
    if (offset < 0 || offset + card.offsetWidth > row.clientWidth) {
      row.scrollLeft += offset - (row.clientWidth - card.offsetWidth) / 2
    }
  }, [current, isClassTest])
  const submitDialog = useRef(null)
  const isPracticeHomework = isHomework && !exam.endsAt
  const canReview = isClassTest || isPracticeHomework
  const usesSubmitDialog = canReview || exam.sunday
  const assessment = isClassTest ? 'class test' : isPracticeHomework || exam.sunday ? 'practice test' : 'exam'
  const layout = sectionLayout(exam.questions)
  const entry = layout[current]
  const question = exam.questions[current]
  const validAnswers = answeredQuestions(answers)
  const answered = Object.keys(validAnswers).length
  const total = exam.questions.length
  const remaining = total - answered
  const unanswered = `${remaining} unanswered ${remaining === 1 ? 'question' : 'questions'}`

  function goToQuestion(index) {
    if (isClassTest && !visited[index]) {
      const nextVisits = { ...visited, [index]: true }
      setVisited(nextVisits)
      saveDraft(nextVisits)
    }
    setCurrent(index)
    if (!isClassTest) questionHeading.current?.focus()
  }

  function saveDraft(visits = visited) {
    if (storageKey) saveClassTestDraft(storageKey, {
      key: exam.revision, answers: latestAnswers.current, visited: visits,
      expiresAt: exam.endsAt + 5000, pending: Boolean(automaticAttempt.current),
    })
  }

  function chooseAnswer(answer) {
    if (automaticAttempt.current || inFlight.current || deadlinePassed(deadline)) return
    latestAnswers.current = { ...latestAnswers.current, [question._id]: answer }
    saveDraft()
    setAnswers(latestAnswers.current)
  }

  async function submit(automatic = false) {
    if (result) return
    const expired = deadlinePassed(deadline)
    const autoSubmitted = isHomework && (automatic || expired || Boolean(automaticAttempt.current))
    if (autoSubmitted) {
      automaticAttempt.current ??= answeredQuestions(latestAnswers.current)
      saveDraft()
      setAutoSubmitting(true)
    } else if (!usesSubmitDialog && !automatic) {
      const confirmation = remaining === 0 ? `Submit your ${assessment}?`
        : `Submit your ${assessment} with ${unanswered}?`
      if (!window.confirm(confirmation)) return
    }

    if (inFlight.current) return
    submitDialog.current?.close()
    const data = {
      answers: automaticAttempt.current ?? answeredQuestions(latestAnswers.current),
      revision: exam.revision,
      ...(isHomework && { autoSubmitted }),
    }
    const keepalive = (isClassTest || autoSubmitted) && new Blob([JSON.stringify(data)]).size < 60 * 1024
    inFlight.current = true
    setSubmitting(true)
    setError(null)
    try {
      setResult(await request(endpoint, {
        method: 'post',
        ...(keepalive && { adapter: 'fetch', fetchOptions: { keepalive: true } }),
        data,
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
  const submitTimed = useEffectEvent(() => { void submit(true) })
  useEffect(() => {
    if (!isHomework || result) return
    const handleVisibilityChange = () => onVisibilityChange()
    const onPageExit = () => submitTimed()
    document.addEventListener('visibilitychange', handleVisibilityChange)
    if (isClassTest) {
      window.addEventListener('pagehide', onPageExit)
      window.addEventListener('popstate', onPageExit, true)
      window.addEventListener('online', handleVisibilityChange)
      handleVisibilityChange()
    }
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('pagehide', onPageExit)
      window.removeEventListener('popstate', onPageExit, true)
      window.removeEventListener('online', handleVisibilityChange)
    }
  }, [isHomework, isClassTest, result])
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

  if (result) return isHomework && !exam.endsAt
    ? <HomeworkPracticeResult result={result} questions={exam.questions} backTo={backTo} backLabel={backLabel} />
    : <ExamResult result={result} questions={exam.questions} backTo={backTo} backLabel={backLabel} showReview={!exam.endsAt}
        onRetry={exam.sunday ? onReload : undefined} />

  return <div data-active-class-test={isClassTest || undefined} className={isPracticeHomework ? 'mx-auto max-w-4xl space-y-3 select-none' : 'space-y-4 select-none'} onCopy={(event) => event.preventDefault()}
    onContextMenu={(event) => event.preventDefault()} onDragStart={(event) => event.preventDefault()}>
    {isClassTest && headerSlot && createPortal(
      <div className="exam-timer" role="timer" aria-label="Time remaining" data-urgent={seconds <= 300}>
        <Clock3 size={16} aria-hidden="true" />
        <div><strong>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</strong>Time left</div>
      </div>, headerSlot,
    )}
    {isClassTest && <div className="exam-stats">
        <div><ClipboardList aria-hidden="true" /><span><strong>{total}</strong>Questions</span></div>
        <div><Award aria-hidden="true" className="text-amber-500" /><span><strong>{exam.questions.reduce((sum, q) => sum + q.points, 0)}</strong>Marks</span></div>
    </div>}
    {!isClassTest && <div className={`flex flex-wrap items-start justify-between gap-3 rounded-2xl border ${isPracticeHomework
      ? 'border-blue-600 bg-linear-to-br from-blue-700 to-indigo-800 p-3 text-white shadow-md shadow-blue-900/15 sm:px-4'
      : 'border-blue-200 bg-blue-50 p-4'}`}>
      <div className="min-w-0">
        <h2 className="text-xl font-bold wrap-anywhere">{exam.title}</h2>
        {!isPracticeHomework && <p className="mt-1 text-sm font-medium text-blue-900">{answered} of {total} answered</p>}
      </div>
      {!isPracticeHomework && <Link to={backTo} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-blue-900 hover:underline"
        onClick={(event) => {
          if (submitting || (answered > 0 && !window.confirm('Leave this exam and discard your answers?'))) event.preventDefault()
        }}>
        <ArrowLeft size={17} aria-hidden="true" /> Exit exam
      </Link>}
      {isPracticeHomework && <div className="w-full space-y-2">
        <div className="flex flex-wrap justify-between gap-x-2 text-sm font-semibold">
          <label htmlFor="homework-answer-progress">Your progress</label>
          <span>{answered} of {total} answered</span>
        </div>
        <progress id="homework-answer-progress" value={answered} max={total}
          className="block h-2 w-full overflow-hidden rounded-full bg-white/25 [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-white [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-white" />
        <p className="flex items-start gap-1.5 pt-1 text-sm text-blue-50">
          <Zap size={16} className="mt-0.5 shrink-0" aria-hidden="true" /> Switching tabs automatically submits your answers.
        </p>
      </div>}
    </div>}
    {!isClassTest && exam.instructions && <section aria-label="Test instructions" className={`rounded-xl border border-slate-200 bg-white ${isPracticeHomework ? 'p-3' : 'p-4'}`}>
      <h3 className="text-sm font-bold">Instructions</h3>
      <p className="mt-1 text-sm whitespace-pre-wrap wrap-anywhere">{exam.instructions}</p>
    </section>}
    <div className={isClassTest ? 'exam-stack' : `grid items-start ${isPracticeHomework ? 'gap-3 lg:grid-cols-[minmax(0,1fr)_15rem]' : 'gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]'}`}>
      <section ref={questionHeading} tabIndex={-1} aria-labelledby="practice-question-title" className="min-w-0 scroll-mt-20">
        {entry && <div className="exam-section"><TestSectionHeading section={entry.section} /></div>}
        <div className={isClassTest ? 'exam-question' : `rounded-2xl border border-slate-200 bg-white shadow-sm ${isPracticeHomework ? 'p-3 sm:p-4' : 'p-4 sm:p-6'}`}>
          <div className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 ${isPracticeHomework ? 'pb-2' : 'pb-3'}`}>
            <h3 id="practice-question-title" className="font-bold text-blue-900">
              Question {current + 1} of {total}
            </h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              {isClassTest && question.type === 'mcq' ? 'MCQ' : questionLabels[question.type]}{question.points !== undefined && ` · ${question.points} ${question.points === 1 ? 'Mark' : 'Marks'}`}
            </span>
          </div>
          <fieldset key={question._id} disabled={submitting || autoSubmitting || seconds === 0} className={`min-w-0 ${isPracticeHomework ? 'mt-3 space-y-1.5' : 'mt-4 space-y-2'}`}>
            <legend className={`max-w-full text-base whitespace-pre-wrap wrap-anywhere ${isClassTest ? 'font-bold' : 'font-semibold'} ${isPracticeHomework ? 'mb-2' : 'mb-3'}`}>
              {canReview && <span className="font-bold text-violet-800">Q{current + 1}.{' '}</span>}{question.prompt}
            </legend>
            {(isPracticeHomework || isClassTest) && question.options?.length > 0 && <p className="mb-2 text-xs text-slate-600">
              {question.type === 'multiple' ? 'Select all answers that apply.' : 'Select one answer.'}
            </p>}
            {question.options?.length ? question.options.map((option, index) => {
              const multiple = question.type === 'multiple'
              const choices = multiple ? answers[question._id] ?? [] : null
              const selected = multiple ? choices.includes(index) : answers[question._id] === index
              return <label key={index}
              className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 text-sm transition-colors focus-within:ring-2 focus-within:ring-blue-600 ${isPracticeHomework ? 'min-h-11 py-1.5' : 'min-h-12 py-2'} ${selected
                ? 'border-blue-500 bg-blue-50 text-blue-950' : 'border-slate-200 hover:bg-slate-50'}`}>
              <input type={multiple ? 'checkbox' : 'radio'} name={question._id} checked={selected}
                onChange={() => chooseAnswer(multiple ? selected ? choices.filter((choice) => choice !== index) : [...choices, index] : index)}
                className="size-4 shrink-0 accent-blue-700" />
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
          {!isClassTest && <div className={`flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 ${isPracticeHomework ? 'mt-3 pt-3' : 'mt-5 pt-4'}`}>
            <Action quiet disabled={current === 0 || submitting} onClick={() => goToQuestion(current - 1)}>
              <ArrowLeft size={16} aria-hidden="true" /> Previous
            </Action>
            <Action quiet={!canReview} disabled={submitting || (!canReview && current === total - 1)} onClick={() => {
              if (current === total - 1) {
                navigationHeading.current?.focus()
              }
              else goToQuestion(current + 1)
            }}>
              {isPracticeHomework ? current === total - 1 ? 'Review answers' : 'Next question' : 'Next'} <ArrowRight size={16} aria-hidden="true" />
            </Action>
          </div>}
        </div>
      </section>
      <aside className={isClassTest ? 'exam-actions' : `min-w-0 rounded-2xl border border-slate-200 bg-white shadow-sm ${isPracticeHomework ? 'space-y-3 p-3' : 'space-y-4 p-4'}`}>
        <div className={isClassTest ? 'exam-navigator' : 'space-y-3'}>
          <div>
            <h3 ref={navigationHeading} tabIndex={canReview ? -1 : undefined} className="scroll-mt-20 rounded-sm font-bold">{isClassTest ? <><LayoutGrid size={16} aria-hidden="true" /> Question Navigator</> : isPracticeHomework ? 'Review your answers' : 'Questions'}</h3>
            {isPracticeHomework && <p className="mt-1 text-sm text-slate-600">Select a question to revisit it before submitting.</p>}
          </div>
          {isClassTest && <div className="exam-key">
            <span><i aria-hidden="true" className="bg-amber-400" />Visited</span>
            <span><i aria-hidden="true" className="border border-slate-300 bg-slate-100" />Not visited</span>
            <span><i aria-hidden="true" className="bg-emerald-600" />Answered</span>
          </div>}
          <nav aria-label="Question navigation" className={isClassTest ? 'exam-numbers' : isPracticeHomework
            ? 'flex gap-1.5 overflow-x-auto overscroll-x-contain p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
            : 'grid max-h-64 grid-cols-5 gap-1.5 overflow-y-auto p-0.5 sm:gap-2'}>
            {exam.questions.map((item, index) => {
              const label = index + 1
              const filled = Object.hasOwn(validAnswers, item._id)
              const status = filled ? 'answered' : !isClassTest ? 'unanswered' : visited[index] ? 'visited' : 'not visited'
              return <button key={item._id} type="button" disabled={submitting} aria-current={index === current ? 'step' : undefined}
                ref={canReview && index === current ? currentCard : null}
                data-status={status} aria-label={`Question ${index + 1}, ${status}`} onClick={() => goToQuestion(index)}
                className={`grid min-h-11 place-items-center rounded-lg border text-sm font-bold tabular-nums ${canReview ? 'min-w-11 shrink-0 px-2' : ''} ${filled
                  ? 'border-emerald-200 bg-emerald-100 text-emerald-900' : 'border-slate-200 bg-slate-50 text-slate-700'} ${index === current
                  ? 'ring-2 ring-blue-700 ring-inset' : ''}`}>
                {label}
              </button>
            })}
          </nav>
          {isClassTest ? <span role="status" className="text-xs font-semibold text-violet-800 tabular-nums">{answered}/{total} answered · Saved on this device</span> : <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium text-slate-600">
            <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-3 rounded-sm border border-emerald-200 bg-emerald-100" /> Answered</span>
            <span className="inline-flex items-center gap-1"><span aria-hidden="true" className="size-3 rounded-sm border border-slate-200 bg-slate-50" /> Unanswered</span>
          </div>}
        </div>
        {isClassTest ? <footer className="exam-footer">
          {error && <p role="alert" className="mx-auto mb-2 max-w-2xl text-sm text-red-700">{error.message}</p>}
          <div>
            {current > 0 && !autoSubmitting && <Action quiet disabled={submitting} onClick={() => goToQuestion(current - 1)}>
              <ArrowLeft size={16} aria-hidden="true" /> Previous
            </Action>}
            {error?.status === 409 ? <Action quiet onClick={onReload}>Reload exam</Action>
              : current < total - 1 && !autoSubmitting
                ? <PrimaryButton disabled={submitting} onClick={() => goToQuestion(current + 1)}>
                  Next <ArrowRight size={17} aria-hidden="true" />
                </PrimaryButton>
                : <PrimaryButton key="submit" loading={submitting} loadingLabel="Submitting..."
                  aria-haspopup={autoSubmitting ? undefined : 'dialog'}
                  onClick={() => autoSubmitting ? submit(true) : submitDialog.current.showModal()}>
                  <Send size={16} aria-hidden="true" /> {autoSubmitting ? 'Retry submission' : 'Submit test'}
                </PrimaryButton>}
          </div>
        </footer> : <>
          {error && <p role="alert" className="text-sm text-red-700">{error.message}</p>}
          {error?.status === 409
            ? <Action quiet onClick={onReload}>Reload exam</Action>
            : <PrimaryButton loading={submitting} loadingLabel="Submitting…"
              aria-haspopup={usesSubmitDialog && !autoSubmitting ? 'dialog' : undefined}
              onClick={() => {
                if (usesSubmitDialog && !autoSubmitting) submitDialog.current.showModal()
                else void submit()
              }}>
              {autoSubmitting ? 'Retry submission' : `Submit ${assessment}`}
            </PrimaryButton>}
        </>}
      </aside>
    </div>
    {usesSubmitDialog && <dialog ref={submitDialog} aria-labelledby="assessment-submit-title" aria-describedby="assessment-submit-description"
      className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-slate-200 bg-white p-5 text-slate-950 shadow-2xl backdrop:bg-slate-950/50 motion-safe:transition-[opacity,translate,scale] motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:translate-y-2 motion-safe:starting:scale-95 motion-safe:starting:opacity-0 motion-safe:backdrop:transition-opacity motion-safe:backdrop:duration-200 motion-safe:backdrop:starting:opacity-0">
      <span className="mb-3 grid size-11 place-items-center rounded-xl bg-blue-50 text-blue-800"><ClipboardList size={21} aria-hidden="true" /></span>
      <h3 id="assessment-submit-title" className="text-lg font-bold">Submit {assessment}?</h3>
      <p id="assessment-submit-description" className="mt-2 text-sm leading-relaxed text-slate-600">
        {remaining > 0 ? `You have ${unanswered}. ` : 'You’ve answered every question. '}
        {exam.sunday ? 'You can review your answers and practice again today.' : 'Once you submit, your answers are final.'}
      </p>
      <div className="mt-5 grid grid-cols-2 items-stretch gap-2">
        <Action quiet onClick={() => submitDialog.current.close()}>Keep working</Action>
        <PrimaryButton onClick={() => submit()}>Submit test</PrimaryButton>
      </div>
    </dialog>}
  </div>
}

export default function StudentPracticeExam({ classTest = false, roomEndpoint, sunday = false }) {
  const { lessonId, homeworkId } = useParams()
  const [query] = useSearchParams()
  const fromHome = sunday || query.get('from') === 'home'
  const fromScores = classTest && query.get('from') === 'scores'
  const returnView = query.get('from') === 'learn' ? 'learn' : 'classes'
  const backTo = roomEndpoint ? { search: '' } : fromScores ? '/student?view=scores' : classTest || fromHome
    ? '/student' : `/student?view=${homeworkId ? 'homework' : returnView}`
  const backLabel = roomEndpoint ? 'Back to lesson' : fromScores ? 'Back to exam scores' : classTest || fromHome
    ? 'Back to dashboard' : homeworkId ? 'Back to homework' : 'Back to lessons'
  const endpoint = sunday ? '/student/sunday-practice' : roomEndpoint ?? (homeworkId ? `/student/homework/${homeworkId}/practice` : `/student/lesson-plans/${lessonId}/practice`)
  const exam = useResource(endpoint)
  const [headerSlot, setHeaderSlot] = useState(null)
  const headerTitle = classTest || exam.data?.endsAt
    ? exam.data?.title || 'Class test'
    : homeworkId ? 'Practice homework' : 'Practice exam'

  const timedPage = classTest || exam.data?.endsAt
  const organization = exam.data?.organization
  return <div data-student-exam-page className="min-h-dvh bg-slate-100 text-slate-950 has-[.test-start]:flex has-[.test-start]:flex-col [@media(min-height:420px)]:has-[.homework-practice-results]:flex [@media(min-height:420px)]:has-[.homework-practice-results]:h-dvh [@media(min-height:420px)]:has-[.homework-practice-results]:flex-col">
    <header className={`shrink-0 ${timedPage ? 'sticky top-0 z-20 border-b border-slate-200 bg-white text-slate-950 shadow-sm' : 'bg-slate-950 text-white'}`}>
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-6">
        {timedPage ? <span className="relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-full bg-indigo-100 text-sm font-bold text-indigo-800 ring-1 ring-slate-200">
          {profileInitials(organization?.name)}
          {organization?.logo && <img key={organization.logo} src={organization.logo} alt={organization.name}
            referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true }}
            className="absolute inset-0 size-full rounded-full bg-white object-contain" />}
        </span> : <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-600 text-white"><ClipboardList size={22} aria-hidden="true" /></span>}
        <h1 className="min-w-0 line-clamp-2 text-base leading-tight font-bold wrap-anywhere sm:text-lg" title={headerTitle}>{headerTitle}</h1>
        <div ref={setHeaderSlot} className="shrink-0 empty:hidden" />
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-4 pt-4 has-[.test-start]:flex has-[.test-start]:w-full has-[.test-start]:flex-1 has-[.test-start]:flex-col has-[.test-start]:pb-0 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 [@media(min-height:420px)]:has-[.homework-practice-results]:flex [@media(min-height:420px)]:has-[.homework-practice-results]:min-h-0 [@media(min-height:420px)]:has-[.homework-practice-results]:w-full [@media(min-height:420px)]:has-[.homework-practice-results]:flex-1 [@media(min-height:420px)]:has-[.homework-practice-results]:flex-col">
      {exam.error && <Link className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-blue-900 hover:underline"
        to={backTo}><ArrowLeft size={17} aria-hidden="true" /> {backLabel}</Link>}
      <Resource resource={exam}>
        {exam.data?.needsStart ? <ClassTestStart headerSlot={headerSlot} key={endpoint} exam={exam.data} endpoint={endpoint}
          backTo={backTo} backLabel={backLabel} onReload={exam.retry} /> : exam.data && <ExamAttempt headerSlot={headerSlot} key={`${endpoint}/${exam.data.revision}`} exam={exam.data}
          endpoint={endpoint} backTo={backTo} backLabel={backLabel} isHomework={Boolean(homeworkId)}
          isClassTest={classTest || Boolean(exam.data.endsAt)} onReload={exam.retry} />}
      </Resource>
    </main>
  </div>
}
