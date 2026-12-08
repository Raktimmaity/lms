import { X } from 'lucide-react'
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { Action } from '../admin/ui.jsx'
import api, { request } from '../../services/api.js'
import FileTypeIcon from './FileTypeIcon.jsx'

const PdfHomeworkPreview = lazy(() => import('./PdfHomeworkPreview.jsx'))
const types = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg' }
const previewImageTypes = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }

export function HomeworkUpload({ path, pdfOnly = false, action, onUploaded }) {
  const input = useRef(null)
  const [file, setFile] = useState(null)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  async function upload(event) {
    event.preventDefault()
    if (!file || sending) return
    const type = types[file.name.split('.').at(-1).toLowerCase()]
    if (!type || pdfOnly && type !== types.pdf) {
      setError(pdfOnly ? 'Select a PDF file.' : 'Select a PDF or JPG file.')
      return
    }
    if (file.size > 8 * 1024 * 1024 || !file.size) {
      setError('Choose a non-empty file up to 8 MB.')
      return
    }

    setError('')
    setSending(true)
    try {
      const result = await request(path, {
        method: 'post', data: file, timeout: 60000,
        headers: { 'Content-Type': type, 'X-File-Name': encodeURIComponent(file.name) },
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

  return <form className="space-y-2" onSubmit={upload}>
    <label className="block text-sm font-semibold">
      {pdfOnly ? 'Homework PDF' : 'Your homework file'}
      <input ref={input} type="file" accept={pdfOnly ? '.pdf,application/pdf' : '.pdf,.jpg,.jpeg,application/pdf,image/jpeg'}
        disabled={sending} className="mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-border p-2 text-sm"
        onChange={(event) => { setFile(event.target.files?.[0] ?? null); setError('') }} />
    </label>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <Action type="submit" quiet disabled={!file || sending}>{sending ? 'Uploading…' : action}</Action>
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
