import { Plus, Trash2 } from 'lucide-react'
import { useFieldArray } from 'react-hook-form'
import { Field } from '../../components/admin/fields.jsx'
import { Action } from '../../components/admin/ui.jsx'

const choiceLabels = ['A', 'B', 'C', 'D']

export default function PracticeQuestionFields({ control, register, errors, lessonQuestions = [] }) {
  const questions = useFieldArray({ control, name: 'questions' })

  return <fieldset className="space-y-4 rounded-2xl border border-border bg-white p-4">
    <legend className="px-1 font-bold">Practice questions</legend>
    {lessonQuestions.length > 0 && <Action quiet
      disabled={questions.fields.length + lessonQuestions.length > 20}
      onClick={() => questions.append(lessonQuestions)}>
      <Plus size={16} aria-hidden="true" /> Add lesson practice to homework ({lessonQuestions.length})
    </Action>}
    {(errors.questions?.root?.message || errors.questions?.message) &&
      <p role="alert" className="text-sm text-red-700">{errors.questions.root?.message ?? errors.questions.message}</p>}
    {questions.fields.map((question, index) => {
      const prefix = `questions.${index}`
      const error = errors.questions?.[index]
      return <fieldset key={question.id} className="space-y-3 rounded-xl border border-border bg-background/60 p-3">
        <legend className="px-1 text-sm font-bold">Q{index + 1}. {question.type === 'mcq' ? 'Multiple choice' : 'Fill in the blank'}</legend>
        <div className="flex justify-end">
          <button type="button" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-red-700 hover:text-red-900"
            aria-label={`Remove question ${index + 1}`} onClick={() => questions.remove(index)}>
            <Trash2 size={16} aria-hidden="true" /> Remove
          </button>
        </div>
        <Field label="Question" multiline rows={2} placeholder={question.type === 'fill' ? 'Use ___ to mark the blank.' : undefined}
          {...register(`${prefix}.prompt`)} error={error?.prompt?.message} />
        {question.type === 'mcq' ? <>
          <div className="grid gap-2 min-[440px]:grid-cols-2">
            {choiceLabels.map((letter, option) => <Field key={letter} label={`Choice ${letter}`}
              {...register(`${prefix}.options.${option}`)} error={error?.options?.[option]?.message} />)}
          </div>
          <Field label="Correct option" {...register(`${prefix}.correctOption`)} error={error?.correctOption?.message}
            options={choiceLabels.map((letter, option) => ({ value: option, label: `Choice ${letter}` }))} />
        </> : <Field label="Correct answer" {...register(`${prefix}.answer`)} error={error?.answer?.message} />}
      </fieldset>
    })}
    <div className="grid gap-2 min-[460px]:grid-cols-2">
      <Action quiet disabled={questions.fields.length >= 20}
        onClick={() => questions.append({ type: 'mcq', prompt: '', options: ['', '', '', ''], correctOption: 0 })}>
        <Plus size={16} aria-hidden="true" /> Add multiple choice
      </Action>
      <Action quiet disabled={questions.fields.length >= 20}
        onClick={() => questions.append({ type: 'fill', prompt: '', answer: '' })}>
        <Plus size={16} aria-hidden="true" /> Add fill in the blank
      </Action>
    </div>
    </fieldset>
}
