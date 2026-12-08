import { CloudUpload, Send, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { Action } from '../admin/ui.jsx'
import api, { request } from '../../services/api.js'
import FileTypeIcon from './FileTypeIcon.jsx'
import PrimaryButton from './PrimaryButton.jsx'

const PdfHomeworkPreview = lazy(() => import('./PdfHomeworkPreview.jsx'))
const types = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg' }
const previewImageTypes = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }

export function HomeworkUpload({ path, onUploaded }) {
  const input = useRef(null)
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  function choose(selected) {
    if (!selected || sending) return
    setFile(null)
    const format = selected.name.split('.').at(-1).toLowerCase()
    if (!Object.hasOwn(types, format)) return setError('Choose a PDF or JPG file.')
    if (!selected.size || selected.size > 8 * 1024 * 1024) return setError('Choose a non-empty file up to 8 MB.')
    setFile({ selected, format })
    setError('')
  }

  async function upload(event) {
    event.preventDefault()
    if (!file || sending) return
    setError('')
    setSending(true)
    try {
      const result = await request(path, {
        method: 'post', data: file.selected, timeout: 60000,
        headers: { 'Content-Type': types[file.format], 'X-File-Name': encodeURIComponent(file.selected.name) },
      })
      if (input.current) input.current.value = ''
      setFile(null)
      onUploaded(result)
    } catch (uploadError) {
      setError(uploadError.message)
    } finally {
      setSending(false)
    }
  }

  return <form className="space-y-4" onSubmit={upload}>
    <div className="space-y-2 rounded-2xl border border-dashed border-violet-400 bg-violet-50/50 p-5 text-center"
      onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
        event.preventDefault()
        if (sending) return
        if (event.dataTransfer.files.length > 1) {
          setFile(null)
          return setError('Choose one file to submit.')
        }
        choose(event.dataTransfer.files[0])
      }}>
      <CloudUpload size={36} className="mx-auto text-primary-dark" aria-hidden="true" />
      <p className="font-bold">Upload your homework</p>
      <p className="text-sm text-secondary">Drag and drop a PDF or JPG up to 8 MB, or choose a file.</p>
      <input ref={input} type="file" accept=".pdf,.jpg,.jpeg,application/pdf,image/jpeg" hidden disabled={sending}
        onChange={(event) => { choose(event.target.files?.[0]); event.target.value = '' }} />
      <Action quiet disabled={sending} onClick={() => input.current?.click()}>Choose File</Action>
    </div>
    {file && <div className="flex items-center gap-3 rounded-xl border border-border bg-white p-3">
      <FileTypeIcon file={{ name: file.selected.name, format: file.format }} />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold wrap-anywhere">{file.selected.name}</p>
        <p className="text-xs text-secondary">{file.selected.size >= 1024 * 1024
          ? `${(file.selected.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.ceil(file.selected.size / 1024)} KB`}</p>
      </div>
      <button type="button" aria-label="Remove selected file" disabled={sending} className="grid size-11 shrink-0 place-items-center rounded-lg"
        onClick={() => { setFile(null); setError('') }}><X size={20} aria-hidden="true" /></button>
    </div>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <PrimaryButton type="submit" disabled={!file} loading={sending} loadingLabel="Submitting…">
      <Send size={18} aria-hidden="true" /> Submit Homework
    </PrimaryButton>
  </form>
}

export function HomeworkAttachments({ files = [], endpoint }) {
  const [preview, setPreview] = useState(null)
  if (!files.length) return null
  return <div className="space-y-1">
    <p className="text-xs font-semibold text-secondary">Attachments</p>
    {files.map((file) => <button type="button" key={file._id} onClick={() => setPreview(file)}
      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm font-semibold text-primary-dark hover:bg-primary-light">
      <FileTypeIcon file={file} /> <span className="wrap-anywhere">{file.name}</span>
    </button>)}
    {preview && <HomeworkFileViewer file={preview} path={`${endpoint}/${preview._id}`} onClose={() => setPreview(null)} />}
  </div>
}

export function HomeworkFileViewer({ file, path, onClose }) {
  const dialog = useRef(null)
  const titleId = useId()
  const [state, setState] = useState(null)

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    let imageUrl
    const word = file.format === 'doc' || file.format === 'docx'
    const imageType = previewImageTypes[file.format]
    api.get(path, {
      ...(word ? { params: { preview: 'text' }, responseType: 'json' } : { responseType: 'arraybuffer' }),
      signal: controller.signal, timeout: 45000,
    }).then(({ data }) => {
      if (controller.signal.aborted) return
      if (imageType) imageUrl = URL.createObjectURL(new Blob([data], { type: imageType }))
      if (word) setState({ text: data.data.text })
      else setState(imageType ? { imageUrl } : { data })
    }).catch((error) => {
      if (!controller.signal.aborted) setState({ error: error.message })
    })
    return () => {
      controller.abort()
      if (imageUrl) URL.revokeObjectURL(imageUrl)
    }
  }, [path, file.format])

  return <dialog ref={dialog} onClose={onClose} aria-labelledby={titleId}
    className="m-auto max-h-[92dvh] w-[calc(100%-1rem)] max-w-3xl overflow-auto rounded-2xl bg-white text-heading shadow-xl backdrop:bg-heading/60">
    <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-border bg-white px-3 py-1">
      <h2 id={titleId} className="min-w-0 text-sm font-bold wrap-anywhere">{file.name}</h2>
      <form method="dialog"><button type="submit" className="grid size-11 place-items-center rounded-lg hover:bg-primary-light" aria-label="Close preview"><X size={20} /></button></form>
    </div>
    <div className="min-h-24 p-2 sm:p-3">
      {!state && <p className="p-3 text-sm text-secondary" role="status">Loading preview…</p>}
      {state?.error && <p className="p-3 text-sm text-red-700" role="alert">{state.error}</p>}
      {state?.imageUrl && <img src={state.imageUrl} alt={file.name} className="mx-auto max-w-full object-contain" />}
      {state?.text !== undefined && <div className="mx-auto max-w-prose space-y-3 p-3 sm:p-6">
        <p className="text-xs font-semibold text-secondary">Word text preview</p>
        <p className="text-sm leading-relaxed whitespace-pre-wrap wrap-anywhere">{state.text || 'This document has no readable text.'}</p>
      </div>}
      {state?.data && <Suspense fallback={<p className="p-3 text-sm text-secondary" role="status">Loading PDF viewer…</p>}>
        <PdfHomeworkPreview data={state.data} />
      </Suspense>}
    </div>
  </dialog>
}
