import { Plus, Trash2, Undo2 } from 'lucide-react'
import { useId } from 'react'
import { useFieldArray } from 'react-hook-form'
import { Field } from '../../components/admin/fields.jsx'
import { Action } from '../../components/admin/ui.jsx'
import FileTypeIcon from '../../components/common/FileTypeIcon.jsx'

export const maxMaterials = 5
const choiceLabels = ['A', 'B', 'C', 'D']

export default function LessonContentFields({ control, register, errors, materials, removed, onToggleRemoval, onFiles }) {
  const videos = useFieldArray({ control, name: 'videos' })
  const questions = useFieldArray({ control, name: 'questions' })
  const materialHint = useId()

  return <>
    <fieldset className="space-y-2 rounded-2xl border border-border bg-white p-4">
      <legend className="px-1 font-bold">Study materials</legend>
      {materials.map((file) => {
        const markedForDeletion = removed.includes(file._id)
        return <div key={file._id} className="flex items-center gap-2 rounded-xl border border-border p-2 text-sm">
          <FileTypeIcon file={file} />
          <span className={`min-w-0 flex-1 wrap-anywhere ${markedForDeletion ? 'text-secondary line-through' : ''}`}>{file.name}</span>
          <button type="button" aria-label={`${markedForDeletion ? 'Undo deletion of' : 'Delete'} ${file.name}`}
            className={`grid size-11 shrink-0 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-current ${markedForDeletion ? 'text-primary-dark' : 'text-red-700 hover:text-red-900'}`}
            onClick={() => onToggleRemoval(file._id)}>
            {markedForDeletion ? <Undo2 size={18} aria-hidden="true" /> : <Trash2 size={18} aria-hidden="true" />}
          </button>
        </div>
      })}
      <label className="block space-y-1 text-sm">
        <span className="font-semibold">Add files</span>
        <input type="file" multiple accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
          aria-describedby={materialHint} className="block w-full min-w-0 rounded-lg border border-border p-2 file:mr-2 file:rounded-md file:border-0 file:bg-primary-light file:px-2 file:py-1 file:font-semibold file:text-primary-dark"
          onChange={(event) => onFiles(Array.from(event.target.files))} />
      </label>
      <p id={materialHint} className="text-xs text-secondary">Up to five PDF, Word, JPG, PNG, or WebP files, 8 MB each.</p>
    </fieldset>
    <fieldset className="space-y-3 rounded-2xl border border-border bg-white p-4">
      <legend className="px-1 font-bold">Video lectures</legend>
      {videos.fields.map((video, index) => <div key={video.id} className="space-y-2 rounded-lg bg-background p-2">
        <Field label="Video title" {...register(`videos.${index}.title`)} error={errors.videos?.[index]?.title?.message} />
        <Field label="YouTube link" type="url" placeholder="https://www.youtube.com/watch?v=…"
          {...register(`videos.${index}.url`)} error={errors.videos?.[index]?.url?.message} />
        <Action quiet onClick={() => videos.remove(index)}>Remove video</Action>
      </div>)}
      <Action quiet disabled={videos.fields.length >= 10} onClick={() => videos.append({ title: '', url: '' })}>Add YouTube video</Action>
    </fieldset>
    <fieldset className="space-y-4 rounded-2xl border border-border bg-white p-4">
      <legend className="px-1 font-bold">Practice questions</legend>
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
  </>
}
