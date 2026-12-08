import { Check, EllipsisVertical, MessageSquare, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { Action, Pagination, Panel, Resource } from '../../components/admin/ui.jsx'
import { HomeworkAttachments, HomeworkFileViewer } from '../../components/common/HomeworkFiles.jsx'
import FileTypeIcon from '../../components/common/FileTypeIcon.jsx'
import { useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'

function RemarksDialog({ item, path, onClose, onReviewed }) {
  const dialog = useRef(null)
  const titleId = useId()
  const [remarks, setRemarks] = useState(item.remarks ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  async function save(event) {
    event.preventDefault()
    if (!remarks.trim() || saving) return
    setSaving(true)
    setError('')
    try {
      await request(`${path}/remarks`, { method: 'patch', data: { remarks: remarks.trim() } })
      toast.success('Remarks saved.')
      dialog.current?.close()
      onReviewed()
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  return <dialog ref={dialog} aria-labelledby={titleId} onClose={onClose}
    className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl bg-white p-4 text-heading shadow-xl backdrop:bg-heading/60">
    <div className="mb-2 flex items-center justify-between gap-2">
      <h3 id={titleId} className="font-bold">Remarks for {item.studentId?.name ?? 'student'}</h3>
      <button type="button" className="org-icon-button shrink-0" aria-label="Close remarks"
        onClick={() => dialog.current.close()}><X size={20} aria-hidden="true" /></button>
    </div>
    <form onSubmit={save} className="space-y-2">
      <label className="block text-sm font-semibold">
        Remarks
        <textarea value={remarks} onChange={(event) => setRemarks(event.target.value)} rows={4} maxLength={3000}
          className="mt-1 block w-full rounded-lg border border-border bg-white p-2 text-base font-normal" />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <Action type="submit" disabled={saving || !remarks.trim()}>{saving ? 'Saving…' : 'Save remarks'}</Action>
    </form>
  </dialog>
}

function Submission({ item, number, path, onReviewed }) {
  const [preview, setPreview] = useState(false)
  const [showRemarks, setShowRemarks] = useState(false)
  const [checking, setChecking] = useState(false)
  const menu = useRef(null)
  const menuId = useId()
  const studentName = item.studentId?.name ?? 'Student'
  const status = item.reviewedAt ? 'Checked' : item.file ? 'Submitted' : 'Not submitted'
  const statusColor = item.reviewedAt ? 'bg-green-100 text-green-800'
    : item.file ? 'bg-primary-light text-primary-dark' : 'bg-slate-100 text-slate-700'

  function positionMenu(event) {
    const trigger = event.currentTarget.getBoundingClientRect()
    menu.current.style.top = `${Math.max(4, Math.min(trigger.bottom + 4, window.innerHeight - 106))}px`
    menu.current.style.right = `${Math.max(4, window.innerWidth - trigger.right)}px`
  }

  async function markChecked() {
    menu.current.hidePopover()
    setChecking(true)
    try {
      await request(`${path}/checked`, { method: 'patch' })
      toast.success('Submission marked as checked.')
      onReviewed()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setChecking(false)
    }
  }

  return <tr>
    <td className="px-2 py-2 text-secondary tabular-nums">{number}</td>
    <th scope="row" className="px-2 py-2 text-left font-semibold wrap-anywhere">{studentName}</th>
    <td className="px-2 py-2">
      <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-1 text-xs font-semibold ${statusColor}`}>
        {status}
      </span>
    </td>
    <td className="px-2">{item.file ? <>
      <button type="button" aria-haspopup="dialog" onClick={() => setPreview(true)}
        className="flex min-h-11 items-center gap-1.5 text-left font-semibold text-primary-dark underline underline-offset-2">
        <FileTypeIcon file={item.file} />
        <span className="max-w-36 wrap-anywhere">{item.file.name}</span>
      </button>
      {preview && <HomeworkFileViewer path={`${path}/file`} file={item.file} onClose={() => setPreview(false)} />}
    </> : <span className="text-secondary">—</span>}</td>
    <td className="w-11">{item.file && <>
      <button type="button" className="org-icon-button" aria-label={`Actions for ${studentName}`}
        popoverTarget={menuId} onClick={positionMenu}><EllipsisVertical size={20} aria-hidden="true" /></button>
      <div id={menuId} ref={menu} popover="auto"
        className="fixed inset-auto m-0 w-36 rounded-xl border border-border bg-white p-1 text-heading shadow-lg">
        <button type="button" className="org-menu-action w-full disabled:opacity-50" disabled={Boolean(item.reviewedAt) || checking}
          onClick={markChecked}><Check size={16} aria-hidden="true" /> Checked</button>
        <button type="button" className="org-menu-action w-full" onClick={() => {
          menu.current.hidePopover()
          setShowRemarks(true)
        }}><MessageSquare size={16} aria-hidden="true" /> Remarks</button>
      </div>
      {showRemarks && <RemarksDialog item={item} path={path} onReviewed={onReviewed} onClose={() => setShowRemarks(false)} />}
    </>}</td>
  </tr>
}

export default function TeacherHomeworkReview({ assignment, path }) {
  const [page, setPage] = useState(1)
  const submissions = useResource(`${path}/submissions?page=${page}`)
  return <>
    {assignment.attachments?.length > 0 && <Panel>
      <HomeworkAttachments files={assignment.attachments} endpoint={`${path}/attachments`} />
    </Panel>}
    <Panel className="space-y-3">
      <h3 className="flex items-center gap-2 font-bold">Student submissions
        {submissions.data && <span className="rounded-full bg-primary-light px-2 py-0.5 text-xs font-semibold tabular-nums text-primary-dark">
          {submissions.data.submittedTotal ?? submissions.data.total} of {submissions.data.total} submitted
        </span>}
      </h3>
      <Resource resource={submissions}>
        {submissions.data?.items.length ? <div className="overflow-x-auto rounded-lg border border-border">
          <table aria-label="Student submissions" className="w-full text-left text-xs">
            <thead className="border-b border-border bg-primary-light text-primary-dark">
              <tr>
                <th scope="col" className="px-2 py-3">SL</th>
                <th scope="col" className="px-2 py-3">Student name</th>
                <th scope="col" className="px-2 py-3">Status</th>
                <th scope="col" className="px-2 py-3">Uploaded file</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {submissions.data.items.map((item, index) => <Submission key={item._id} item={item}
                number={(page - 1) * submissions.data.limit + index + 1}
                path={`${path}/submissions/${item._id}`} onReviewed={submissions.retry} />)}
            </tbody>
          </table>
        </div> : <p className="text-xs text-secondary">No students available for this homework.</p>}
      </Resource>
      <Pagination list={{ data: submissions.data, page, setPage }} />
    </Panel>
  </>
}
