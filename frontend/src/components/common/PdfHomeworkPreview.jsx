import { useEffect, useRef, useState } from 'react'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { Action } from '../admin/ui.jsx'

GlobalWorkerOptions.workerSrc = workerUrl

export default function PdfHomeworkPreview({ data }) {
  const canvas = useRef(null)
  const [document, setDocument] = useState(null)
  const [pageNumber, setPageNumber] = useState(1)
  const [error, setError] = useState('')

  useEffect(() => {
    const task = getDocument({ data: data.slice(0), isEvalSupported: false })
    let active = true
    task.promise.then((pdf) => {
      if (active) setDocument(pdf)
    }, () => {
      if (active) setError('This PDF could not be opened in the preview.')
    })
    return () => {
      active = false
      void task.destroy().catch(() => {})
    }
  }, [data])

  useEffect(() => {
    if (!document) return
    let active = true
    let render
    document.getPage(pageNumber).then((page) => {
      if (!active) return
      const target = canvas.current
      const width = page.getViewport({ scale: 1 }).width
      const viewport = page.getViewport({ scale: Math.min(2, 1100 / width) })
      target.width = viewport.width
      target.height = viewport.height
      render = page.render({ canvas: target, canvasContext: target.getContext('2d'), viewport })
      return render.promise
    }).catch(() => {
      if (active) setError('This page could not be displayed.')
    })
    return () => { active = false; render?.cancel() }
  }, [document, pageNumber])

  if (error) return <p className="p-3 text-sm text-red-700" role="alert">{error}</p>

  return <div>
    {!document && <p role="status" className="p-3 text-sm text-secondary">Opening PDF…</p>}
    <canvas ref={canvas} aria-label={`PDF page ${pageNumber}`} className="mx-auto block h-auto max-w-full" hidden={!document} />
    {document?.numPages > 1 && <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
      <Action quiet disabled={pageNumber === 1} onClick={() => setPageNumber(pageNumber - 1)}>Previous</Action>
      <span className="text-xs text-secondary">Page {pageNumber} of {document.numPages}</span>
      <Action quiet disabled={pageNumber === document.numPages} onClick={() => setPageNumber(pageNumber + 1)}>Next</Action>
    </div>}
  </div>
}
