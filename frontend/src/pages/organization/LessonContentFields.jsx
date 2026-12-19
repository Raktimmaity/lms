import { Check, CloudUpload, Paperclip, Plus, Trash2, Undo2, X, Video } from 'lucide-react'
import { useId, useState } from 'react'
import { useFieldArray } from 'react-hook-form'
import { Field } from '../../components/admin/fields.jsx'
import FileTypeIcon from '../../components/common/FileTypeIcon.jsx'

export const maxMaterials = 10
export const maxVideos = 10
const mb = 1024 * 1024

function sizeLabel(size) {
  return size < mb ? `${Math.ceil(size / 1024)} KB` : `${(size / mb).toFixed(1)} MB`
}

export default function LessonContentFields({ control, register, errors, materials, removed, onToggleRemoval, onFiles, files, saving }) {
  const videos = useFieldArray({ control, name: 'videos' })
  const materialHint = useId()
  const [notice, setNotice] = useState('')
  const [dragging, setDragging] = useState(false)
  const count = materials.length - removed.length + files.length
  const remaining = maxMaterials - count

  function addFiles(list) {
    if (saving || !list.length) return
    const incoming = Array.from(list)
    if (incoming.length > remaining) {
      setNotice(remaining ? `You can add ${remaining} more. Select fewer files.` : 'Remove a file before adding another.')
      return
    }
    const invalid = incoming.find((file) => !file.size || file.size > 8 * mb || !/\.(pdf|docx?|jpe?g|png|webp)$/i.test(file.name))
    if (invalid) {
      setNotice(`Could not add this selection. Check the format and size of ${invalid.name}.`)
      return
    }
    setNotice('')
    onFiles([...files, ...incoming])
  }

  return <>
    <fieldset disabled={saving} className="min-w-0 space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-sm">
      <legend className="sr-only">Study materials</legend>
      <div className="flex items-center gap-2">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-light text-primary-dark">
          <Paperclip size={18} aria-hidden="true" />
        </span>
        <h4 className="flex-1 font-bold">Study materials</h4>
        <span className="rounded-full bg-primary-light px-2.5 py-1 text-xs font-bold text-primary-dark" aria-live="polite">{count} / {maxMaterials}</span>
      </div>
      <label onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files) }}
        className={`flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed p-4 text-center transition-colors focus-within:ring-2 focus-within:ring-primary [&>*]:pointer-events-none ${dragging
          ? 'border-primary bg-primary-light' : 'border-border bg-background'} ${remaining > 0 ? 'cursor-pointer hover:border-primary' : ''}`}>
        <CloudUpload size={30} className="text-primary-dark" aria-hidden="true" />
        <span className="text-sm font-semibold">{remaining > 0 ? 'Drop files here or choose from your device' : 'File limit reached'}</span>
        <span id={materialHint} className="text-xs text-secondary">PDF, Word, JPG, PNG or WebP · Up to 8 MB each</span>
        {remaining > 0 && <>
          <span className="mt-1 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white">{count ? 'Add more files' : 'Choose files'}</span>
          <input type="file" className="sr-only" multiple accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp"
            aria-label="Choose study materials" aria-describedby={materialHint}
            onChange={(event) => { addFiles(event.target.files); event.target.value = '' }} />
        </>}
      </label>
      {notice && <p role="alert" className="text-sm text-red-700 wrap-anywhere">{notice}</p>}
      {materials.map((file) => {
        const deleted = removed.includes(file._id)
        return <div key={file._id} className="flex items-center gap-2 rounded-xl border border-border p-2 text-sm">
          <FileTypeIcon file={file} />
          <span className={`min-w-0 flex-1 wrap-anywhere ${deleted ? 'text-secondary line-through' : ''}`}>{file.name}</span>
          <button type="button" aria-label={`${deleted ? 'Restore' : 'Remove'} ${file.name}`}
            className="grid size-11 shrink-0 place-items-center rounded-xl text-primary-dark hover:bg-primary-light"
            onClick={() => {
              if (deleted && !remaining) return setNotice('Remove a file before restoring this one.')
              setNotice('')
              onToggleRemoval(file._id)
            }}>
            {deleted ? <Undo2 size={18} aria-hidden="true" /> : <Trash2 size={18} aria-hidden="true" />}
          </button>
        </div>
      })}
      {files.length > 0 && <div className="divide-y divide-border">
        {files.map((file, index) => <div key={index} className="flex items-center gap-2 py-2">
          <FileTypeIcon file={file} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium wrap-anywhere">{file.name}</p>
            <p className="flex items-center gap-1 text-xs text-secondary">{sizeLabel(file.size)} · <Check size={14} className="text-green-600" aria-hidden="true" /> Ready</p>
          </div>
          <button type="button" aria-label={`Remove ${file.name}`} className="grid size-11 shrink-0 place-items-center rounded-xl text-red-700 hover:bg-red-50"
            onClick={() => { setNotice(''); onFiles(files.filter((_, i) => i !== index)) }}><X size={18} aria-hidden="true" /></button>
        </div>)}
        <p className="pt-2 text-xs text-secondary">Files upload when you save the lesson plan.</p>
      </div>}
    </fieldset>
    <fieldset disabled={saving} className="min-w-0 space-y-3 rounded-2xl border border-border bg-surface p-4 shadow-sm">
      <legend className="sr-only">Video lectures</legend>
      <div className="flex items-center gap-2">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-red-50 text-red-700"><Video size={20} aria-hidden="true" /></span>
        <h4 className="flex-1 font-bold">Video lectures</h4>
        <span className="rounded-full bg-primary-light px-2.5 py-1 text-xs font-bold text-primary-dark">{videos.fields.length} / {maxVideos}</span>
      </div>
      {!videos.fields.length && <p className="text-sm text-secondary">Share YouTube videos for students to watch with this lesson.</p>}
      {videos.fields.map((video, index) => <div key={video.id} className="space-y-3 rounded-xl border border-border bg-background p-3 [&_input]:bg-surface">
        <div className="flex items-center justify-between">
          <h5 className="text-sm font-bold text-primary-dark">Video {index + 1}</h5>
          <button type="button" aria-label={`Remove video ${index + 1}`} onClick={() => videos.remove(index)}
            className="flex min-h-11 items-center gap-1 text-xs font-semibold text-red-700"><Trash2 size={15} aria-hidden="true" /> Remove</button>
        </div>
        <Field label="Video title" placeholder="e.g. Past tense explained" maxLength={120}
          {...register(`videos.${index}.title`)} error={errors.videos?.[index]?.title?.message} />
        <Field label="YouTube link" type="url" placeholder="https://youtu.be/…" maxLength={2048}
          {...register(`videos.${index}.url`)} error={errors.videos?.[index]?.url?.message} />
      </div>)}
      <button type="button" disabled={videos.fields.length >= maxVideos} onClick={() => videos.append({ title: '', url: '' })}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary-light text-sm font-semibold text-primary-dark disabled:opacity-60">
        <Plus size={17} aria-hidden="true" /> {videos.fields.length ? 'Add another video' : 'Add YouTube video'}
      </button>
    </fieldset>
  </>
}
