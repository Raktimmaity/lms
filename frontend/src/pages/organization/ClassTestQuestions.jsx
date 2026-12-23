import { Download, FileSpreadsheet, Plus, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useFieldArray, useWatch } from 'react-hook-form'
import { Field } from '../../components/admin/fields.jsx'
import { Action } from '../../components/admin/ui.jsx'
import { questionLabels, sectionLayout } from '../../components/common/classTest.js'

const letters = ['A', 'B', 'C', 'D']

export default function ClassTestQuestions({ control, setValue, register, errors, busy, setBusy }) {
  const questions = useFieldArray({ control, name: 'questions' })
  const values = useWatch({ control, name: 'questions' }) ?? []
  const layout = sectionLayout(values)
  const [type, setType] = useState('mcq')

  const picker = useRef(null)
  const [notice, setNotice] = useState(null)

  async function downloadDemo(sectioned) {
    setBusy(true)
    setNotice(null)
    try {
      const { demoWorkbook } = await import('./classTestExcel.js')
      const blob = new Blob([await demoWorkbook(sectioned)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = sectioned ? 'English-paper-A-F.xlsx' : 'Class-test-demo.xlsx'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(link.href), 10000)
    } catch {
      setNotice({ error: true, text: 'Unable to prepare the demo. Please try again.' })
    } finally {
      setBusy(false)
    }
  }

  async function upload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setBusy(true)
    setNotice(null)
    try {
      if (!file.name.toLowerCase().endsWith('.xlsx') || file.size > 2 * 1024 * 1024) {
        throw new Error('Choose an .xlsx workbook up to 2 MB.')
      }
      const { readQuestions } = await import('./classTestExcel.js')
      const imported = await readQuestions(await file.arrayBuffer(), 100 - questions.fields.length)
      // Checkbox group values are strings until the form schema converts them on submission.
      questions.append(imported.map((item) => item.type === 'multiple'
        ? { ...item, correctOptions: item.correctOptions.map(String) } : item), { shouldFocus: false })
      setNotice({ text: 'Questions imported: ' + imported.length + '. Review or edit them below.' })
    } catch (error) {
      setNotice({ error: true, text: error.message })
    } finally {
      setBusy(false)
    }
  }

  function removeQuestion(index) {
    const current = values[index]
    const next = values[index + 1]
    questions.remove(index)
    if (current.sectionTitle != null && next && next.sectionTitle == null) {
      setValue('questions.' + index + '.sectionTitle', current.sectionTitle)
      setValue('questions.' + index + '.sectionInstructions', current.sectionInstructions ?? '')
    }
  }

  function addQuestion(newSection = false) {
    const question = { type, prompt: '', points: 1 }
    if (newSection || !questions.fields.length) question.sectionTitle = questionLabels[type]
    if (type === 'mcq' || type === 'multiple') question.options = ['', '', '', '']
    if (type === 'mcq' || type === 'boolean') question.correctOption = 0
    if (type === 'multiple') question.correctOptions = []
    if (type === 'fill') question.answer = ''
    questions.append(question)
  }

  return <fieldset disabled={busy} className="min-w-0 space-y-3">
    <legend className="sr-only">Test questions</legend>
    <div className="space-y-3 rounded-2xl border border-border bg-background p-3">
      <h3 className="flex items-center gap-2 font-bold"><FileSpreadsheet className="text-green-600" size={20} /> Import from Excel</h3>
      <p className="text-sm text-secondary">Use the demo for all six question types. Upload adds to your questions, up to 100 in total (.xlsx, 2 MB).</p>
      <div className="grid gap-2 min-[410px]:grid-cols-2">
        <Action quiet onClick={() => downloadDemo(false)}><Download size={16} /> Download demo Excel</Action>
        <Action onClick={() => picker.current.click()} disabled={questions.fields.length >= 100}>
          <Upload size={16} /> Upload Excel
        </Action>
      </div>
      <button type="button" onClick={() => downloadDemo(true)} className="flex min-h-11 items-center gap-2 text-left text-sm font-semibold text-primary-dark hover:underline">
        <Download size={16} /> Download sample paper A-F (90 marks)
      </button>
      <input hidden ref={picker} type="file" accept=".xlsx" aria-label="Upload Excel questions" onChange={upload} />
      {busy && <p role="status" className="text-sm text-secondary">Processing workbook...</p>}
      {notice && <p role={notice.error ? 'alert' : 'status'} className={notice.error ? 'text-sm text-red-700' : 'text-sm text-green-800'}>{notice.text}</p>}
    </div>
    <h3 className="text-sm font-bold">Questions ({questions.fields.length}/100)</h3>
    {questions.fields.map((question, index) => {
      const prefix = `questions.${index}`
      const error = errors.questions?.[index]
      const hasChoices = question.type === 'mcq' || question.type === 'multiple'
      const singleChoice = question.type === 'mcq' || question.type === 'boolean'
      const header = values[index]?.sectionTitle != null
      const entry = layout[index]
      return <div key={question.id} className="space-y-3">
        {header && <div className="space-y-2 rounded-xl border border-border bg-primary-light p-3">
          <h4 className="font-bold text-primary-dark">Section {entry?.section.letter} ({entry?.section.total} marks)</h4>
          <Field label="Section title" maxLength={120} {...register(prefix + '.sectionTitle')} error={error?.sectionTitle?.message} />
          <Field label="Instructions or passage (optional)" multiline rows={3} maxLength={5000}
            placeholder="Shared directions, word bank or reading passage" {...register(prefix + '.sectionInstructions')}
            error={error?.sectionInstructions?.message} />
          {index > 0 && <button type="button" className="min-h-10 text-sm font-semibold text-primary-dark" onClick={() => {
            if (values[index].sectionInstructions && !window.confirm('Remove this heading and its instructions? All questions will be kept.')) return
            setValue(prefix + '.sectionInstructions', undefined)
            setValue(prefix + '.sectionTitle', undefined)
          }}>Merge with previous section</button>}
        </div>}
        {!header && <button type="button" className="text-xs font-semibold text-primary-dark hover:underline"
          onClick={() => setValue(prefix + '.sectionTitle', questionLabels[question.type])}>Start a section here</button>}
      <fieldset className="space-y-3 rounded-xl border border-border bg-background p-3">
        <legend className="px-1 text-sm font-semibold">Q{entry?.number ?? index + 1}. {questionLabels[question.type]}</legend>
        <div className="flex items-end justify-between gap-3">
          <Field label="Points" type="number" min={1} max={100} step={1}
            {...register(`${prefix}.points`, { valueAsNumber: true })} error={error?.points?.message} />
          <button type="button" onClick={() => removeQuestion(index)} aria-label={`Remove question ${index + 1}`}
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
        {(question.type === 'short' || question.type === 'long') && <>
          <Field label="Model answer (optional)" multiline rows={3} maxLength={3000}
            {...register(prefix + '.answer')} error={error?.answer?.message} />
          <p className="text-xs text-secondary">Only teachers see this guide when grading written answers.</p>
        </>}
      </fieldset>
      </div>
    })}
    {(errors.questions?.root?.message || errors.questions?.message) &&
      <p role="alert" className="text-sm text-red-700">{errors.questions.root?.message ?? errors.questions.message}</p>}
    <div className="flex flex-wrap items-end gap-2">
      <Field label="Question type" name="classTestQuestionType" value={type} onChange={(event) => setType(event.target.value)}
        options={Object.entries(questionLabels).map(([value, label]) => ({ value, label }))} />
      <Action quiet onClick={() => addQuestion()} disabled={questions.fields.length >= 100}>
        <Plus size={16} aria-hidden="true" /> Add question
      </Action>
      {questions.fields.length > 0 && <Action onClick={() => addQuestion(true)} disabled={questions.fields.length >= 100}>
        <Plus size={16} aria-hidden="true" /> Add section
      </Action>}
    </div>
  </fieldset>
}
