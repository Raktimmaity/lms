import { CloudUpload, Download, Eye, Minus, Paperclip, Plus, Send, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { Action } from '../admin/ui.jsx'
import { readPreviewFile, request } from '../../services/api.js'
import FileTypeIcon from './FileTypeIcon.jsx'
import PrimaryButton from './PrimaryButton.jsx'

const PdfHomeworkPreview = lazy(() => import('./PdfHomeworkPreview.jsx'))
const types = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg' }
const previewImageTypes = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }

export function HomeworkFileDescription({ file }) {
  const format = (file.format || file.name.split('.').at(-1)).toLowerCase()
  const type = format === 'pdf' ? 'PDF document' : Object.hasOwn(previewImageTypes, format) ? 'Image file' : 'Document'
  const size = file.size >= 1024 * 1024 ? `${(file.size / (1024 * 1024)).toFixed(1)} MB` : `${Math.ceil(file.size / 1024)} KB`
  return Number.isFinite(file.size) ? `${type} · ${size}` : type
}

export function HomeworkUpload({ path, onUploaded, compact = false }) {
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

  return <form className={compact ? 'space-y-2' : 'space-y-4'} onSubmit={upload}>
    <div className={`space-y-2 rounded-2xl border border-dashed border-violet-400 bg-violet-50/50 text-center ${compact ? 'p-3 text-sm' : 'p-5'}`}
      onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
        event.preventDefault()
        if (sending) return
        if (event.dataTransfer.files.length > 1) {
          setFile(null)
          return setError('Choose one file to submit.')
        }
        choose(event.dataTransfer.files[0])
      }}>
      <CloudUpload size={compact ? 24 : 36} className="mx-auto text-primary-dark" aria-hidden="true" />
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

function CompactAttachment({ file, path, onPreview }) {
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')

  async function download() {
    setError('')
    setDownloading(true)
    try {
      const { data, type } = await readPreviewFile(path)
      const url = URL.createObjectURL(new Blob([data], { type }))
      const link = document.createElement('a')
      link.href = url
      link.download = file.name
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (downloadError) {
      setError(downloadError.message)
    } finally {
      setDownloading(false)
    }
  }

  return <li className="rounded-xl border border-border bg-white p-2.5 shadow-sm">
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
      <FileTypeIcon file={file} />
      <div className="min-w-0">
        <p className="text-xs leading-tight font-bold wrap-anywhere">{file.name}</p>
        <p className="mt-0.5 text-[.68rem] text-secondary"><HomeworkFileDescription file={file} /></p>
      </div>
      <div className="flex items-center gap-1">
        <button type="button" onClick={onPreview} aria-haspopup="dialog" aria-label={`Preview ${file.name}`}
          className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-300 px-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50">
          <Eye size={16} aria-hidden="true" />
        </button>
        <button type="button" onClick={download} disabled={downloading} aria-busy={downloading} aria-label={`Download ${file.name}`}
          className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center gap-1 rounded-lg bg-blue-700 px-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60">
          <Download size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
    {error && <p role="alert" className="mt-1 text-xs text-red-700">{error}</p>}
  </li>
}

export function HomeworkAttachments({ files = [], endpoint, compact = false }) {
  const [preview, setPreview] = useState(null)
  if (!files.length) return null
  return <div className="space-y-1">
    {compact ? <>
      <h3 className="flex items-center gap-1.5 text-sm font-bold"><Paperclip size={16} aria-hidden="true" /> Attachments ({files.length})</h3>
      <ul className="space-y-1.5">{files.map((file) => <CompactAttachment key={file._id} file={file}
        path={`${endpoint}/${file._id}`} onPreview={() => setPreview(file)} />)}</ul>
    </> : <>
      <p className="text-xs font-semibold text-secondary">Attachments</p>
      {files.map((file) => <button type="button" key={file._id} onClick={() => setPreview(file)}
        className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-sm font-semibold text-primary-dark hover:bg-primary-light">
        <FileTypeIcon file={file} /> <span className="wrap-anywhere">{file.name}</span>
      </button>)}
    </>}
    {preview && <HomeworkFileViewer file={preview} path={`${endpoint}/${preview._id}`} onClose={() => setPreview(null)} />}
  </div>
}

export function HomeworkFileViewer({ file, path, onClose, loadFile }) {
  const dialog = useRef(null)
  const viewport = useRef(null)
  const titleId = useId()
  const [state, setState] = useState(null)
  const [zoom, setZoom] = useState(1)

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  useEffect(() => {
    let active = true
    let imageUrl
    const word = file.format === 'doc' || file.format === 'docx'
    const imageType = previewImageTypes[file.format]
    const pending = loadFile ? loadFile() : readPreviewFile(path, { previewText: word })
    pending.then(({ data, text }) => {
      if (!active) return
      if (imageType) imageUrl = URL.createObjectURL(new Blob([data], { type: imageType }))
      setState({ path, ...(word ? { text } : imageType ? { imageUrl } : { data }) })
    }).catch((error) => {
      if (active) setState({ path, error: error.message })
    })
    return () => {
      active = false
      if (imageUrl) URL.revokeObjectURL(imageUrl)
    }
  }, [path, file.format, loadFile])

  useEffect(() => {
    const surface = viewport.current
    let pinchDistance = 0

    function handleWheel(event) {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      setZoom((value) => clampPreviewZoom(value * Math.exp(-event.deltaY * 0.01)))
    }

    function handlePinch(event) {
      if (event.touches.length !== 2) {
        pinchDistance = 0
        return
      }
      if (event.cancelable) event.preventDefault()
      const [first, second] = event.touches
      const distance = Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY)
      const scale = pinchDistance > 0 ? distance / pinchDistance : 1
      pinchDistance = distance
      setZoom((value) => clampPreviewZoom(value * scale))
    }

    surface.addEventListener('wheel', handleWheel, { passive: false })
    surface.addEventListener('touchstart', handlePinch, { passive: false })
    surface.addEventListener('touchmove', handlePinch, { passive: false })
    surface.addEventListener('touchend', handlePinch)
    surface.addEventListener('touchcancel', handlePinch)
    return () => {
      surface.removeEventListener('wheel', handleWheel)
      surface.removeEventListener('touchstart', handlePinch)
      surface.removeEventListener('touchmove', handlePinch)
      surface.removeEventListener('touchend', handlePinch)
      surface.removeEventListener('touchcancel', handlePinch)
    }
  }, [])

  const preview = state?.path === path ? state : null
  const canZoom = preview && !preview.error
  return <dialog ref={dialog} onClose={onClose} aria-labelledby={titleId} onKeyDown={(event) => {
    if (!canZoom || (!event.ctrlKey && !event.metaKey) || !['+', '=', '-', '0'].includes(event.key)) return
    event.preventDefault()
    if (event.key === '0') setZoom(1)
    else setZoom((value) => clampPreviewZoom(value + (event.key === '-' ? -.25 : .25)))
  }} className="m-auto max-h-[92dvh] w-[calc(100%-1rem)] max-w-3xl overflow-hidden rounded-2xl bg-white text-heading shadow-xl open:flex open:flex-col backdrop:bg-heading/60">
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-white px-3 py-1">
      <h2 id={titleId} className="min-w-0 truncate text-sm font-bold" title={file.name}>{file.name}</h2>
      <form method="dialog"><button type="submit" className="grid size-11 place-items-center rounded-lg hover:bg-primary-light" aria-label="Close preview"><X size={20} /></button></form>
    </div>
    {canZoom && <div className="flex shrink-0 items-center justify-center gap-1 border-b border-border bg-white p-1" role="group" aria-label="Preview zoom">
      <button type="button" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom((value) => clampPreviewZoom(value - .25))}
        className="grid size-9 place-items-center rounded-lg hover:bg-blue-50 disabled:opacity-40"><Minus size={17} aria-hidden="true" /></button>
      <button type="button" aria-label="Reset zoom" onClick={() => setZoom(1)} className="min-h-9 min-w-14 rounded-lg text-xs font-semibold hover:bg-blue-50">
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" aria-label="Zoom in" disabled={zoom >= 4} onClick={() => setZoom((value) => clampPreviewZoom(value + .25))}
        className="grid size-9 place-items-center rounded-lg hover:bg-blue-50 disabled:opacity-40"><Plus size={17} aria-hidden="true" /></button>
    </div>}
    <div ref={viewport} data-preview-viewport className="min-h-0 max-h-[72dvh] overflow-auto overscroll-contain p-2 sm:p-3" style={{ touchAction: 'pan-x pan-y' }}>
      {!preview && <p className="p-3 text-sm text-secondary" role="status">Loading preview…</p>}
      {preview?.error && <p className="p-3 text-sm text-red-700" role="alert">{preview.error}</p>}
      {canZoom && <>
        {preview.imageUrl && <img src={preview.imageUrl} alt={file.name} draggable={false} className="block h-auto max-w-none" style={{ width: `${zoom * 100}%` }} />}
        {preview.text !== undefined && <div className="space-y-2 p-3" style={{ width: `${zoom * 100}%`, fontSize: `${zoom * .875}rem` }}>
          <p className="font-semibold text-secondary">Word text preview</p>
          <p className="leading-relaxed whitespace-pre-wrap wrap-anywhere">{preview.text || 'This document has no readable text.'}</p>
        </div>}
        {preview.data && <Suspense fallback={<p className="p-3 text-sm text-secondary" role="status">Loading PDF viewer…</p>}>
          <PdfHomeworkPreview data={preview.data} zoom={zoom} />
        </Suspense>}
      </>}
    </div>
  </dialog>
}

function clampPreviewZoom(value) {
  return Math.max(1, Math.min(4, value))
}
