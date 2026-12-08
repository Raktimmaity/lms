import { pretty } from '../../../components/admin/options.js'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { toggleStatus } from '../../../components/admin/forms.js'
import { Action, PageHeader, Panel, Resource, Rows, Status } from '../../../components/admin/ui.jsx'
import { useResource } from '../../../hooks/useResource.js'
import { request } from '../../../services/api.js'
import OrganizationLoginLink from './OrganizationLoginLink.jsx'

const root = '/super-admin'

function DeleteOrganizationDialog({ item, onClose, onDeleted }) {
  const dialog = useRef(null)
  const [confirmation, setConfirmation] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const matches = confirmation.trim() === item.organizationCode

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
  }, [])

  async function remove(event) {
    event.preventDefault()
    if (!matches || pending) return
    setPending(true)
    setError('')
    try {
      await request(`/organizations/${item._id}`, { method: 'delete', data: { confirmation: confirmation.trim() } })
      toast.success('Organization permanently deleted.')
      onDeleted()
    } catch (reason) {
      setError(reason.message)
      setPending(false)
    }
  }

  return <dialog ref={dialog} aria-labelledby="delete-organization-title" onClose={onClose}
    onCancel={(event) => { if (pending) event.preventDefault() }}
    className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-white p-5 text-heading shadow-xl backdrop:bg-heading/60">
    <h2 id="delete-organization-title" className="text-xl font-bold">Delete {item.name}?</h2>
    <p className="my-3 text-sm text-secondary">
      This permanently deletes the organization, its records, and the accounts that belong only to it. Shared teacher accounts are kept.
    </p>
    <form className="space-y-3" onSubmit={remove}>
      <label className="block text-sm">
        Type <strong className="break-all">{item.organizationCode}</strong> to confirm.
        <input value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={pending}
          autoComplete="off" spellCheck={false} className="mt-2 block min-h-11 w-full rounded-lg border border-border px-3" />
      </label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Action quiet disabled={pending} onClick={() => { dialog.current.close(); onClose() }}>Cancel</Action>
        <button type="submit" disabled={!matches || pending}
          className="min-h-11 rounded-xl bg-red-700 px-4 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50">
          {pending ? 'Deleting…' : 'Permanently delete'}
        </button>
      </div>
    </form>
  </dialog>
}

export default function OrganizationDetails() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [showDelete, setShowDelete] = useState(false)
  const organization = useResource(`/organizations/${id}`)
  const teachers = useResource(`/teachers?organizationId=${id}&limit=5`)
  const batches = useResource(`/batches?organizationId=${id}&limit=5`)
  const item = organization.data

  return (
    <Resource resource={organization}>
      {item && <div className="space-y-4">
        <PageHeader title={item.name} description={item.organizationCode} create={`${root}/organizations/${id}/edit`} action="Edit organization" />
        <Panel>
          <h2 className="mb-4 text-lg font-bold">Overview</h2>
          <Rows values={[
            ['Type', pretty(item.type)], ['Primary subject', item.primarySubject || 'English'], ['Status', <Status value={item.status} />],
            ['Description', item.description], ['Contact person', item.contactPerson],
            ['Email', item.email], ['Mobile', item.mobile], ['Address', item.address],
            ['Statistics', `${item.teacherCount} active teachers · ${item.activeBatchCount} active batches · ${item.batchCount} total batches`],
          ]} />
          <div className="mt-5"><OrganizationLoginLink code={item.organizationCode} /></div>
          <div className="mt-5"><Action quiet onClick={() => toggleStatus('/organizations', item, organization.retry)}>{item.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</Action></div>
        </Panel>
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel>
            <h2 className="mb-3 text-lg font-bold">Teachers</h2>
            <Resource resource={teachers} empty={teachers.data?.items.length === 0}>
              <ul className="divide-y divide-border">{teachers.data?.items.map((teacher) => (
                <li key={teacher._id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span className="wrap-anywhere">{teacher.name}</span>
                  <Status value={teacher.memberships.find((membership) => membership.organizationId?._id === id)?.status} />
                </li>
              ))}</ul>
            </Resource>
            <div className="mt-4 flex flex-wrap gap-2">
              <Action quiet to={`${root}/teachers?organizationId=${id}`}>View teachers</Action>
              {item.status === 'ACTIVE' && !item.teacherAccountId && <Action to={`${root}/teachers?assign=${id}`}>Assign Teacher</Action>}
            </div>
          </Panel>
          <Panel>
            <h2 className="mb-3 text-lg font-bold">Batches</h2>
            <Resource resource={batches} empty={batches.data?.items.length === 0}>
              <ul className="divide-y divide-border">{batches.data?.items.map((batch) => (
                <li key={batch._id}><Link className="flex min-h-11 items-center text-sm font-semibold text-primary-dark wrap-anywhere" to={`${root}/batches/${batch._id}`}>{batch.name}</Link></li>
              ))}</ul>
            </Resource>
            <div className="mt-4 flex flex-wrap gap-2">
              <Action quiet to={`${root}/batches?organizationId=${id}`}>View batches</Action>
              {item.status === 'ACTIVE' && <Action to={`${root}/batches/new?organizationId=${id}`}>Create Batch</Action>}
            </div>
          </Panel>
        </div>
        <Panel className="border-red-200!">
          <h2 className="font-bold">Permanently delete organization</h2>
          <button type="button" aria-haspopup="dialog" onClick={() => setShowDelete(true)}
            className="mt-3 min-h-11 rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50">
            Delete organization
          </button>
        </Panel>
        {showDelete && <DeleteOrganizationDialog item={item} onClose={() => setShowDelete(false)}
          onDeleted={() => navigate(`${root}/organizations`, { replace: true })} />}
      </div>}
    </Resource>
  )
}
