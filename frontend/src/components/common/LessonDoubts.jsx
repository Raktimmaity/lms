import { useId, useRef, useState } from 'react'
import { CalendarDays, Check, ChevronDown, Clock3, Ellipsis, GraduationCap, MessageCircleQuestionMark, Pencil, RefreshCw, Reply, Trash2, UserRound } from 'lucide-react'
import toast from 'react-hot-toast'
import { Field } from '../admin/fields.jsx'
import { Action, Pagination, Panel, Resource } from '../admin/ui.jsx'
import { request } from '../../services/api.js'
import { formatTime } from './formatTime.js'
import { LessonDate } from './LessonSummary.jsx'

const messageLimit = 2000

export function AskDoubt({ path, portal, topics, onSent }) {
  const [classId, setClassId] = useState('')
  const [lessonPlanId, setLessonPlanId] = useState('')
  const [question, setQuestion] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const classes = portal.data?.classes ?? []
  const lessons = classId ? (topics.data ?? []).filter(({ batchId }) => batchId === classId) : []
  const classPlaceholder = portal.loading ? 'Loading classes…' : topics.loading ? 'Loading lesson topics…'
    : topics.error ? 'Lesson topics unavailable' : classes.length ? 'Choose a class' : 'No classes available'
  const topicPlaceholder = !classId ? 'Choose a class first' : lessons.length ? 'Choose a topic' : 'No lesson plans for this class'

  async function submit(event) {
    event.preventDefault()
    if (sending || !question.trim() || !lessons.some(({ _id }) => _id === lessonPlanId)) return
    setSending(true)
    setError('')
    try {
      await request(path, { method: 'post', data: { lessonPlanId, question: question.trim() } })
      setQuestion('')
      toast.success('Doubt sent to your teacher.')
      onSent()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSending(false)
    }
  }

  return <Panel>
      <form onSubmit={submit} className="space-y-3">
        <Field name="doubt-class" label="Class" required disabled={sending || !classes.length || !topics.data} value={classId}
          onChange={(event) => {
            setClassId(event.target.value)
            setLessonPlanId('')
          }}
          options={[{ value: '', label: classPlaceholder }, ...classes.map(({ _id, name }) => ({ value: _id, label: name }))]} />
        {portal.error && <Resource resource={portal} />}
        <Field name="doubt-topic" label="Lesson plan topic" required disabled={sending || !lessons.length} value={lessonPlanId}
          onChange={(event) => setLessonPlanId(event.target.value)}
          options={[{ value: '', label: topicPlaceholder }, ...lessons.map(({ _id, topic, title, date, startTime }) => ({
            value: _id, label: `${topic} · ${title} · ${date} at ${formatTime(startTime)}`,
          }))]} />
        {topics.error && <Resource resource={topics} />}
        <Field name="doubt-question" label="Your question" multiline rows={4} required maxLength={messageLimit}
          disabled={sending} value={question} onChange={(event) => setQuestion(event.target.value)} />
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="grid">
          <Action type="submit" disabled={sending || !lessonPlanId || !question.trim()}>
            {sending ? 'Sending…' : 'Ask Doubt'}
          </Action>
        </div>
      </form>
    </Panel>
}

function ReplyForm({ path, onSent }) {
  const id = useId()
  const [reply, setReply] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (sending || !reply.trim()) return
    setSending(true)
    setError('')
    try {
      await request(path, { method: 'patch', data: { reply: reply.trim() } })
      toast.success('Reply sent.')
      onSent()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSending(false)
    }
  }

  return <form onSubmit={submit} className="space-y-2">
    <Field id={id} name="reply" label="Your reply" multiline rows={3} required maxLength={messageLimit}
      disabled={sending} value={reply} onChange={(event) => setReply(event.target.value)} />
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <Action type="submit" disabled={sending || !reply.trim()}>{sending ? 'Sending…' : 'Send reply'}</Action>
  </form>
}

function studentAvatarInitials(name) {
  const names = name.trim().split(/\s+/u)
  const first = names[0].match(/\p{L}\p{M}*/gu)?.[0] ?? ''
  const last = names.length > 1 ? names.at(-1).match(/\p{L}\p{M}*/gu)?.at(-1) ?? '' : ''
  return `${first}${last}`.toLocaleUpperCase()
}

function DoubtCard({ doubt, path, teacher, organizationLogo, onChanged, onDeleted }) {
  const fieldId = useId()
  const menu = useRef(null)
  const trigger = useRef(null)
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [failedLogo, setFailedLogo] = useState(null)
  const endpoint = `${path}/${doubt._id}`
  const ReplyStatusIcon = doubt.reply ? Check : Clock3
  const initials = !teacher && studentAvatarInitials(doubt.studentName ?? '')

  function closeMenu() {
    menu.current.open = false
    trigger.current.focus()
  }

  async function save(event) {
    event.preventDefault()
    if (saving || doubt.reply || !draft?.trim()) return
    setSaving(true)
    setError('')
    try {
      await request(endpoint, { method: 'patch', data: { question: draft.trim() } })
      setDraft(null)
      toast.success('Doubt updated.')
      onChanged()
    } catch (failure) {
      if (failure.status === 409) {
        setDraft(null)
        toast.error(failure.message)
        onChanged()
      } else setError(failure.message)
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    closeMenu()
    if (saving || !window.confirm('Delete this doubt and any teacher reply?')) return
    setSaving(true)
    setError('')
    try {
      await request(endpoint, { method: 'delete' })
      toast.success('Doubt deleted.')
      onDeleted()
    } catch (failure) {
      setError(failure.message)
    } finally {
      setSaving(false)
    }
  }

  const Container = teacher ? 'div' : Panel
  return <Container className={teacher ? 'space-y-3 border-t border-border px-4 pt-3 pb-4' : 'space-y-4'}>
    {!teacher && <div className="flex items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-800">
        <MessageCircleQuestionMark size={21} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="text-base leading-snug font-bold wrap-anywhere">{doubt.topic}</h3>
        <p className="mt-1 text-sm leading-snug text-secondary wrap-anywhere">{doubt.lessonTitle}</p>
      </div>
      <details ref={menu} className="relative shrink-0" onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
      }} onKeyDown={(event) => {
        if (event.key === 'Escape' && menu.current.open) closeMenu()
      }}>
        <summary ref={trigger} aria-label={`Actions for ${doubt.topic} doubt`}
          className="grid size-11 cursor-pointer list-none place-items-center rounded-xl border border-border text-secondary hover:bg-background focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
          <Ellipsis size={21} className="rotate-90" aria-hidden="true" />
        </summary>
        <div className="absolute top-full right-0 z-10 w-36 rounded-xl border border-border bg-white p-1 shadow-lg">
          {!doubt.reply && <button type="button" disabled={saving} onClick={() => {
            closeMenu()
            setError('')
            setDraft(doubt.question)
          }} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm hover:bg-background disabled:opacity-50">
            <Pencil size={16} aria-hidden="true" /> Edit
          </button>}
          <button type="button" disabled={saving} onClick={remove}
            className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm text-red-700 hover:bg-red-50 disabled:opacity-50">
            <Trash2 size={16} aria-hidden="true" /> Delete
          </button>
        </div>
      </details>
    </div>}
    {!teacher && <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="rounded-lg bg-background px-2 py-1 font-semibold wrap-anywhere">{doubt.className}</span>
      <span className="inline-flex items-center gap-1.5 text-secondary">
        <CalendarDays size={14} aria-hidden="true" /> <LessonDate value={doubt.lessonDate} />
      </span>
      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 font-semibold ${doubt.reply
        ? 'bg-emerald-700 text-white' : 'bg-amber-600 text-white'}`}>
        <ReplyStatusIcon size={13} aria-hidden="true" /> {doubt.reply ? 'Replied' : 'Awaiting reply'}
      </span>
    </div>}
    {teacher && <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-secondary">
      <span className="font-semibold wrap-anywhere">{doubt.lessonTitle}</span>
      <span className="inline-flex items-center gap-1"><CalendarDays size={14} aria-hidden="true" /><LessonDate value={doubt.lessonDate} /></span>
    </p>}
    {draft === null || doubt.reply ? <div className={teacher ? '' : 'flex items-start gap-2.5'}>
      {!teacher && <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-violet-100 text-xs font-bold text-violet-800">
        {initials || <UserRound size={16} />}
      </span>}
      <div className={`min-w-0 bg-background p-3 ${teacher ? 'rounded-xl' : 'rounded-2xl rounded-tl-sm'}`}>
        <p className="text-xs font-bold">{teacher ? 'Student question' : 'You'}</p>
        <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">{doubt.question}</p>
      </div>
    </div>
      : <form onSubmit={save} className="space-y-2">
        <Field id={fieldId} name="question" label="Edit your question" multiline rows={3} required autoFocus
          maxLength={messageLimit} disabled={saving} value={draft} onChange={(event) => setDraft(event.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Action type="submit" disabled={saving || !draft.trim() || draft.trim() === doubt.question}>
            {saving ? 'Saving…' : 'Save changes'}
          </Action>
          <Action quiet disabled={saving} onClick={() => {
            setDraft(null)
            setError('')
            trigger.current?.focus()
          }}>Cancel</Action>
        </div>
      </form>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {doubt.reply ? <div className={teacher ? '' : 'relative ml-4 flex items-start gap-2.5 pl-4 before:absolute before:-top-4 before:left-0 before:h-8 before:w-4 before:rounded-bl-lg before:border-b-2 before:border-l-2 before:border-border'}>
      {!teacher && <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-emerald-100 text-emerald-800">
        {organizationLogo && failedLogo !== organizationLogo
          ? <img src={organizationLogo} alt="" className="size-full bg-white object-contain" onError={() => setFailedLogo(organizationLogo)} />
          : <GraduationCap size={17} aria-hidden="true" />}
      </span>}
      <div className={`min-w-0 border border-border p-3 ${teacher ? 'rounded-xl border-l-4 border-l-emerald-600' : 'rounded-2xl rounded-tl-sm'}`}>
        <p className="flex items-center gap-1.5 text-xs font-bold">
          {teacher && <Reply size={15} className="text-emerald-600" aria-hidden="true" />}
          {teacher ? 'Your reply' : 'Teacher'}
        </p>
        <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">{doubt.reply}</p>
      </div>
    </div> : teacher && <ReplyForm path={`${endpoint}/reply`} onSent={onChanged} />}
  </Container>
}

function TeacherDoubtInbox({ path, doubts }) {
  const [openDoubt, setOpenDoubt] = useState(null)
  const classes = doubts.data?.classes ?? doubts.previousData?.classes ?? []
  const activeClass = doubts.filters.className ?? ''
  const items = doubts.data?.items ?? []
  const expandedId = openDoubt ?? (activeClass && doubts.data?.total === 1 ? items[0]?._id : null)

  function filterClass(value) {
    setOpenDoubt(null)
    if (value !== activeClass) doubts.setFilter('className', value)
  }

  return <section aria-labelledby="teacher-doubts-heading" className="space-y-3 pt-2">
    <header className="flex items-center justify-between gap-3">
      <h2 id="teacher-doubts-heading" className="text-lg font-bold">Inbox</h2>
      <Action quiet onClick={doubts.retry} disabled={doubts.loading} aria-label="Refresh doubts" aria-busy={doubts.loading}>
        <RefreshCw size={18} aria-hidden="true" className={doubts.loading ? 'motion-safe:animate-spin' : undefined} />
      </Action>
    </header>
    {classes.length > 0 && <div role="group" aria-label="Filter doubts by class"
      className="flex gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {['', ...classes].map((label) => <button key={label} type="button" aria-pressed={activeClass === label}
        onClick={() => filterClass(label)}
        className="min-h-9 shrink-0 rounded-full border border-border bg-surface px-3 text-xs font-semibold whitespace-nowrap text-secondary hover:bg-primary-light focus-visible:outline-2 focus-visible:outline-primary aria-pressed:border-primary-dark aria-pressed:bg-primary-dark aria-pressed:text-white">
        {label || 'All classes'}
      </button>)}
    </div>}
    <Resource resource={doubts}>
      {doubts.data && (items.length > 0 ? <ul className="space-y-2.5">
        {items.map((doubt) => {
          const open = expandedId === doubt._id
          const detailsId = `teacher-doubt-${doubt._id}`
          const StatusIcon = doubt.reply ? Check : Clock3
          return <li key={doubt._id} className="rounded-2xl border border-border bg-surface shadow-sm">
            <button type="button" aria-expanded={open} aria-controls={detailsId}
              onClick={() => setOpenDoubt(open ? '' : doubt._id)}
              className="flex w-full cursor-pointer items-start gap-3 rounded-2xl px-4 py-3 text-left hover:bg-primary-light focus-visible:outline-2 focus-visible:outline-primary">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary-light text-primary-dark">
                <MessageCircleQuestionMark size={20} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1 space-y-1.5">
                <span className="block text-sm font-bold wrap-anywhere">{doubt.topic}</span>
                <span className="block text-xs text-secondary wrap-anywhere">{doubt.studentName} · {doubt.classLabel}</span>
                {!open && <span className="line-clamp-2 text-sm text-heading wrap-anywhere">{doubt.question}</span>}
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold
                  ${doubt.reply ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}>
                  <StatusIcon size={13} aria-hidden="true" /> {doubt.reply ? 'Replied' : 'Awaiting reply'}
                </span>
              </span>
              <ChevronDown size={18} className={`mt-1 shrink-0 text-secondary ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            <div id={detailsId} hidden={!open}>
              {open && <DoubtCard teacher doubt={doubt} path={path} onChanged={doubts.retry} />}
            </div>
          </li>
        })}
      </ul> : <Panel><p className="text-sm text-secondary">{activeClass ? 'No doubts for this class.' : 'No student doubts yet.'}</p></Panel>)}
      <Pagination list={doubts} />
    </Resource>
  </section>
}

export default function LessonDoubts({ path, doubts, teacher = false, organizationLogo, onAsk }) {
  if (teacher) return <TeacherDoubtInbox path={path} doubts={doubts} />

  return <section aria-labelledby="lesson-doubts-heading" className="space-y-3 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="lesson-doubts-heading" className="text-base font-bold">My doubts</h2>
        <div className="ml-auto flex flex-wrap justify-end gap-2">
          <Action quiet onClick={doubts.retry} disabled={doubts.loading}
            aria-label={doubts.loading ? 'Refreshing doubts' : 'Refresh doubts'} aria-busy={doubts.loading}>
            <RefreshCw size={18} aria-hidden="true" className={doubts.loading ? 'motion-safe:animate-spin' : undefined} />
          </Action>
          {onAsk && <Action onClick={onAsk}>Ask Doubt</Action>}
        </div>
      </div>
      <Resource resource={doubts}>
        {doubts.data && (doubts.data.items.length ? <ul className="space-y-3">
          {doubts.data.items.map((doubt) => <li key={doubt._id}>
            <DoubtCard doubt={doubt} path={path} organizationLogo={organizationLogo} onChanged={doubts.retry} onDeleted={() => {
              if (doubts.page > 1 && doubts.data.items.length === 1) doubts.setPage(doubts.page - 1)
              else doubts.retry()
            }} />
          </li>)}
        </ul> : <Panel className="grid min-h-72 w-full place-items-center text-center">
            <div className="grid justify-items-center gap-4">
              <span className="grid size-20 place-items-center rounded-full bg-violet-100 text-violet-700 motion-safe:animate-bounce [animation-iteration-count:2]">
                <MessageCircleQuestionMark size={36} aria-hidden="true" />
              </span>
              <p className="font-semibold">You haven’t sent any doubts yet.</p>
            </div>
          </Panel>)}
        <Pagination list={doubts} />
      </Resource>
  </section>
}
