import { useRef } from 'react'
import { Check, ListChecks, Plus, TextCursorInput, Trash2 } from 'lucide-react'
import { useController, useFieldArray } from 'react-hook-form'
import { Field } from '../../components/admin/fields.jsx'
import { Action } from '../../components/admin/ui.jsx'

const limit = 20
const choiceLabels = ['A', 'B', 'C', 'D']
const types = {
  mcq: { label: 'Multiple choice', hint: 'Four options, one correct answer', Icon: ListChecks, tone: 'bg-primary-light text-primary-dark' },
  fill: { label: 'Fill in the blank', hint: 'A sentence with a missing word', Icon: TextCursorInput, tone: 'bg-teal-100 text-teal-900' },
}

function AnswerChoices({ control, register, prefix, error }) {
  const { field } = useController({ control, name: `${prefix}.correctOption` })
  return <fieldset className="min-w-0 space-y-2">
    <legend className="text-sm font-semibold">Answer choices</legend>
    <p className="text-xs text-secondary">Tap the circle beside the correct answer.</p>
    {choiceLabels.map((letter, index) => {
      const selected = Number(field.value) === index
      const message = error?.options?.[index]?.message
      const id = `${prefix}.options.${index}`
      return <div key={letter}>
        <div className={`flex items-center gap-1 rounded-xl border pr-1 focus-within:ring-2 focus-within:ring-primary/40 ${message
          ? 'border-red-600' : selected ? 'border-green-600 bg-green-600/5' : 'border-border bg-background'}`}>
          <label className="grid size-12 shrink-0 cursor-pointer place-items-center">
            <input type="radio" name={field.name} value={index} checked={selected}
              ref={index === 0 ? field.ref : undefined} onBlur={field.onBlur} onChange={() => field.onChange(index)}
              aria-label={`Mark choice ${letter} as correct`} className="peer sr-only" />
            <span className={`grid size-8 place-items-center rounded-full text-sm font-bold peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 ${selected
              ? 'bg-green-600 text-white' : 'border border-border bg-surface text-secondary'}`}>{letter}</span>
          </label>
          <input {...register(id)} aria-label={`Choice ${letter}`} placeholder={`Choice ${letter}`} maxLength={250}
            aria-invalid={Boolean(message)} aria-describedby={message ? `${id}-error` : undefined}
            className="min-h-12 min-w-0 flex-1 bg-transparent text-base outline-none" />
          {selected && <span className="mr-1 inline-flex items-center gap-1 rounded-full bg-green-600 px-2 py-1 text-xs font-semibold text-white">
            <Check size={13} aria-hidden="true" /> Correct
          </span>}
        </div>
        {message && <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-red-700">{message}</p>}
      </div>
    })}
    {error?.correctOption && <p role="alert" className="text-sm text-red-700">{error.correctOption.message}</p>}
  </fieldset>
}

function BlankPrompt({ control, prefix }) {
  const input = useRef(null)
  const { field, fieldState } = useController({ control, name: `${prefix}.prompt` })
  function insertBlank() {
    const element = input.current
    const { value, selectionStart, selectionEnd } = element
    const next = value.slice(0, selectionStart) + '___' + value.slice(selectionEnd)
    if (next.length > 500) return
    field.onChange(next)
    element.focus()
    requestAnimationFrame(() => input.current?.setSelectionRange(selectionStart + 3, selectionStart + 3))
  }
  return <div>
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <label htmlFor={field.name} className="text-sm font-semibold">Sentence</label>
      <button type="button" onClick={insertBlank} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary-dark hover:underline">
        <Plus size={15} aria-hidden="true" /> Insert blank
      </button>
    </div>
    <textarea {...field} ref={(node) => { input.current = node; field.ref(node) }} id={field.name}
      maxLength={500} rows={3} placeholder="The sun rises in the ___."
      aria-invalid={fieldState.invalid} aria-describedby={`${field.name}-hint`}
      className="block w-full rounded-xl border border-border bg-background px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-primary" />
    <p id={`${field.name}-hint`} className={`mt-1 text-xs ${fieldState.error ? 'text-red-700' : 'text-secondary'}`}>
      {fieldState.error?.message ?? 'Place the cursor where the missing word belongs, then tap Insert blank.'}
    </p>
  </div>
}

export default function PracticeQuestionFields({ control, register, errors, lessonQuestions = [] }) {
  const questions = useFieldArray({ control, name: 'questions' })
  const count = questions.fields.length
  const message = errors.questions?.root?.message ?? errors.questions?.message

  function addQuestion(type) {
    const answer = type === 'mcq' ? { options: ['', '', '', ''], correctOption: 0 } : { answer: '' }
    questions.append({ type, prompt: '', ...answer }, { focusName: `questions.${count}.prompt` })
  }

  return <fieldset className="min-w-0 space-y-4">
    <legend className="sr-only">Practice questions</legend>
    {lessonQuestions.length > 0 && <Action quiet disabled={count + lessonQuestions.length > limit}
      onClick={() => questions.append(lessonQuestions)}>
      <Plus size={16} aria-hidden="true" /> Add lesson practice to homework ({lessonQuestions.length})
    </Action>}
    {questions.fields.map((question, index) => {
      const prefix = `questions.${index}`
      const error = errors.questions?.[index]
      const { label, Icon, tone } = types[question.type]
      return <fieldset key={question.id} className="min-w-0 space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-sm">
        <legend className="sr-only">Question {index + 1}. {label}</legend>
        <div className="flex items-center gap-2 border-b border-border pb-2">
          <span className="text-sm font-bold">Q{index + 1}</span>
          <span className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold ${tone}`}>
            <Icon size={16} aria-hidden="true" /> {label}
          </span>
          <button type="button" className="ml-auto grid size-11 shrink-0 place-items-center rounded-xl text-red-700 hover:bg-red-50"
            aria-label={`Remove question ${index + 1}`} onClick={() => questions.remove(index)}>
            <Trash2 size={18} aria-hidden="true" />
          </button>
        </div>
        {question.type === 'mcq' ? <>
          <Field label="Question" multiline rows={3} maxLength={500} placeholder="What is the past tense of go?"
            {...register(`${prefix}.prompt`)} error={error?.prompt?.message} />
          <AnswerChoices control={control} register={register} prefix={prefix} error={error} />
        </> : <>
          <BlankPrompt control={control} prefix={prefix} />
          <Field label="Correct answer" placeholder="e.g. east" maxLength={250}
            {...register(`${prefix}.answer`)} error={error?.answer?.message} />
        </>}
      </fieldset>
    })}
    <div className="space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-bold">{count === limit ? 'Question limit reached' : count ? 'Add another question' : 'Add a question'}</h4>
        <span aria-live="polite" className="shrink-0 rounded-full bg-primary-light px-2.5 py-1 text-xs font-bold text-primary-dark">{count} / {limit}</span>
      </div>
      {message && <p role="alert" className="text-sm text-red-700">{message}</p>}
      {count < limit && Object.entries(types).map(([type, { label, hint, Icon, tone }]) =>
        <button key={type} type="button" aria-label={`Add ${label.toLowerCase()}`} onClick={() => addQuestion(type)}
          className="flex w-full items-center gap-3 rounded-xl border border-border p-3 text-left transition-colors hover:border-primary hover:bg-background focus-visible:outline-2 focus-visible:outline-primary">
          <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${tone}`}><Icon size={21} aria-hidden="true" /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold">{label}</span>
            <span className="mt-0.5 block text-xs text-secondary">{hint}</span>
          </span>
          <Plus size={19} className="shrink-0 text-primary-dark" aria-hidden="true" />
        </button>)}
    </div>
  </fieldset>
}
