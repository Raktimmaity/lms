import { useState } from 'react'
import toast from 'react-hot-toast'
import { Action, Pagination, Resource } from '../../components/admin/ui.jsx'
import { HomeworkAttachments, HomeworkFileViewer, HomeworkUpload } from '../../components/common/HomeworkFiles.jsx'
import { useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'

function Submission({ item, path, onReviewed }) {
  const [preview, setPreview] = useState(false)
  const [remarks, setRemarks] = useState(item.remarks ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save(event) {
    event.preventDefault()
    if (!remarks.trim() || saving) return
    setSaving(true)
    setError('')
    try {
      await request(`${path}/remarks`, { method: 'patch', data: { remarks: remarks.trim() } })
      toast.success('Remarks saved.')
      onReviewed()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  return <li className="space-y-2 rounded-xl border border-border bg-background p-3">
    <div className="flex flex-wrap items-start justify-between gap-1">
      <div className="min-w-0">
        <p className="text-sm font-bold wrap-anywhere">{item.studentId?.name ?? 'Student'}</p>
        <p className="text-xs text-secondary">{item.reviewedAt ? 'Reviewed' : 'Awaiting review'}</p>
      </div>
      <Action quiet onClick={() => setPreview(true)}>Preview file</Action>
    </div>
    <p className="text-xs text-secondary wrap-anywhere">{item.file.name}</p>
    <form onSubmit={save} className="space-y-2">
      <label className="block text-sm font-semibold">
        Remarks
        <textarea value={remarks} onChange={(event) => setRemarks(event.target.value)} rows={2} maxLength={3000}
          className="mt-1 block w-full rounded-lg border border-border bg-white p-2 text-base font-normal" />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <Action type="submit" disabled={saving || !remarks.trim()}>{saving ? 'Saving…' : 'Save remarks'}</Action>
    </form>
    {preview && <HomeworkFileViewer path={`${path}/file`} file={item.file} onClose={() => setPreview(false)} />}
  </li>
}

export default function TeacherHomeworkReview({ assignment, path, onUploaded }) {
  const [page, setPage] = useState(1)
  const submissions = useResource(`${path}/submissions?page=${page}`)
  return <div className="mt-3 space-y-4 border-t border-border pt-3">
    <section className="space-y-2">
      <HomeworkAttachments files={assignment.attachments} endpoint={`${path}/attachments`} />
      {(assignment.attachments?.length ?? 0) < 5 && <HomeworkUpload path={`${path}/attachments`} pdfOnly action="Attach PDF" onUploaded={onUploaded} />}
    </section>
    <section className="space-y-2">
      <h3 className="text-sm font-bold">Student submissions {submissions.data && `(${submissions.data.total})`}</h3>
      <Resource resource={submissions}>
        {submissions.data?.items.length ? <ul className="space-y-2">
          {submissions.data.items.map((item) => <Submission key={item._id} item={item}
            path={`${path}/submissions/${item._id}`} onReviewed={submissions.retry} />)}
        </ul> : <p className="text-xs text-secondary">No submissions yet.</p>}
      </Resource>
      <Pagination list={{ data: submissions.data, page, setPage }} />
    </section>
  </div>
}
