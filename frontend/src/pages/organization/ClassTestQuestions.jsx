import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useFieldArray } from 'react-hook-form'
import { Field } from '../../components/admin/fields.jsx'
import { Action } from '../../components/admin/ui.jsx'
import { questionLabels } from '../../components/common/classTest.js'

const letters = ['A', 'B', 'C', 'D']

export default function ClassTestQuestions({ control, register, errors }) {
  const questions = useFieldArray({ control, name: 'questions' })
  const [type, setType] = useState('mcq')

  function addQuestion() {
    const question = { type, prompt: '', points: 1 }
    if (type === 'mcq' || type === 'multiple') question.options = ['', '', '', '']
    if (type === 'mcq' || type === 'boolean') question.correctOption = 0
    if (type === 'multiple') question.correctOptions = []
    if (type === 'fill') question.answer = ''
    questions.append(question)
  }

  return <fieldset className="space-y-3 rounded-2xl border border-border p-3 sm:p-4">
    <legend className="px-1 font-bold">Test questions</legend>
    {questions.fields.map((question, index) => {
      const prefix = `questions.${index}`
      const error = errors.questions?.[index]
      const hasChoices = question.type === 'mcq' || question.type === 'multiple'
      const singleChoice = question.type === 'mcq' || question.type === 'boolean'
      return <fieldset key={question.id} className="space-y-3 rounded-xl border border-border bg-background p-3">
        <legend className="px-1 text-sm font-semibold">Q{index + 1}. {questionLabels[question.type]}</legend>
        <div className="flex items-end justify-between gap-3">
          <Field label="Points" type="number" min={1} max={100} step={1}
            {...register(`${prefix}.points`, { valueAsNumber: true })} error={error?.points?.message} />
          <button type="button" onClick={() => questions.remove(index)} aria-label={`Remove question ${index + 1}`}
            className="grid size-11 shrink-0 place-items-center text-red-700"><Trash2 size={18} aria-hidden="true" /></button>
        </div>
        <Field label="Question" multiline rows={2} {...register(`${prefix}.prompt`)} error={error?.prompt?.message} />
        {hasChoices && <div className="grid gap-2 sm:grid-cols-2">
          {letters.map((letter, option) => <Field key={letter} label={`Choice ${letter}`}
            {...register(`${prefix}.options.${option}`)} error={error?.options?.[option]?.message} />)}
        </div>}
        {singleChoice && <Field label="Correct answer" {...register(`${prefix}.correctOption`)}
          error={error?.correctOption?.message}
          options={(hasChoices ? letters : ['True', 'False']).map((label, value) => ({ label, value }))} />}
        {question.type === 'multiple' && <fieldset className="space-y-1">
          <legend className="text-sm font-semibold">Correct choices</legend>
          <div className="flex flex-wrap gap-4">
            {letters.map((letter, option) => <label key={letter} className="inline-flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" value={String(option)} {...register(`${prefix}.correctOptions`)} /> {letter}
            </label>)}
          </div>
          {error?.correctOptions?.message && <p role="alert" className="text-sm text-red-700">{error.correctOptions.message}</p>}
        </fieldset>}
        {question.type === 'fill' && <Field label="Correct answer" {...register(`${prefix}.answer`)} error={error?.answer?.message} />}
        {(question.type === 'short' || question.type === 'long') && <p className="text-xs text-secondary">Mark written answers after submission.</p>}
      </fieldset>
    })}
    {(errors.questions?.root?.message || errors.questions?.message) &&
      <p role="alert" className="text-sm text-red-700">{errors.questions.root?.message ?? errors.questions.message}</p>}
    <div className="flex flex-wrap items-end gap-2">
      <Field label="Question type" name="classTestQuestionType" value={type} onChange={(event) => setType(event.target.value)}
        options={Object.entries(questionLabels).map(([value, label]) => ({ value, label }))} />
      <Action quiet onClick={addQuestion} disabled={questions.fields.length >= 20}>
        <Plus size={16} aria-hidden="true" /> Add question
      </Action>
    </div>
  </fieldset>
}
