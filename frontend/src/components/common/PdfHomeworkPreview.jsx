import { useEffect, useRef, useState } from 'react'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

function PdfPage({ pdf, number }) {
  const canvas = useRef(null)
  const [nearby, setNearby] = useState(number === 1)
  const [aspectRatio, setAspectRatio] = useState('1 / 1.414')
  const [error, setError] = useState('')

  useEffect(() => {
    if (number === 1) return
    const target = canvas.current
    const observer = new IntersectionObserver(([entry]) => setNearby(entry.isIntersecting), {
      root: target.closest('[data-preview-viewport]'), rootMargin: '350px 0px',
    })
    observer.observe(target)
    return () => observer.disconnect()
  }, [number])

  useEffect(() => {
    if (!nearby) return
    const target = canvas.current
    let active = true
    let render
    pdf.getPage(number).then((page) => {
      if (!active) return
      const width = page.getViewport({ scale: 1 }).width
      const viewport = page.getViewport({ scale: Math.min(2, 1100 / width) })
      setAspectRatio(`${viewport.width} / ${viewport.height}`)
      target.width = viewport.width
      target.height = viewport.height
      render = page.render({ canvas: target, canvasContext: target.getContext('2d'), viewport })
      return render.promise
    }).catch(() => {
      if (active) setError(`Page ${number} could not be displayed.`)
    })
    return () => {
      active = false
      render?.cancel()
      target.width = 1
      target.height = 1
    }
  }, [pdf, number, nearby])

  return <div className="relative bg-white shadow-sm">
    <canvas ref={canvas} aria-label={`PDF page ${number}`} className="block w-full" style={{ aspectRatio }} />
    {error && <p role="alert" className="absolute inset-x-0 top-0 p-3 text-sm text-red-700">{error}</p>}
  </div>
}

export default function PdfHomeworkPreview({ data, zoom }) {
  const [pdf, setPdf] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const task = getDocument({ data: data.slice(0), isEvalSupported: false })
    let active = true
    task.promise.then((document) => {
      if (active) setPdf(document)
    }, () => {
      if (active) setError('This PDF could not be opened in the preview.')
    })
    return () => {
      active = false
      void task.destroy().catch(() => {})
    }
  }, [data])

  if (error) return <p className="p-3 text-sm text-red-700" role="alert">{error}</p>
  if (!pdf) return <p role="status" className="p-3 text-sm text-secondary">Opening PDF…</p>

  return <div className="overflow-x-auto">
    <div className="space-y-2 bg-slate-100" style={{ width: `${zoom * 100}%` }} role="group" aria-label={`${pdf.numPages} PDF pages`}>
      {Array.from({ length: pdf.numPages }, (_, index) => index + 1).map((number) => <PdfPage key={number} pdf={pdf} number={number} />)}
    </div>
  </div>
}
