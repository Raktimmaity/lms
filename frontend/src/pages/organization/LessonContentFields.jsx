import { Trash2, Undo2 } from 'lucide-react'
import { useId } from 'react'
import { useFieldArray } from 'react-hook-form'
import { Field } from '../../components/admin/fields.jsx'
import { Action } from '../../components/admin/ui.jsx'
import FileTypeIcon from '../../components/common/FileTypeIcon.jsx'

import PracticeQuestionFields from './PracticeQuestionFields.jsx'

export const maxMaterials = 5

export default function LessonContentFields({ control, register, errors, materials, removed, onToggleRemoval, onFiles }) {
  const videos = useFieldArray({ control, name: 'videos' })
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
    <PracticeQuestionFields control={control} register={register} errors={errors} />
  </>
}
