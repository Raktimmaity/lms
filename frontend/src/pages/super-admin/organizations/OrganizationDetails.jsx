import { pretty } from '../../../components/admin/options.js'
import { Link, useParams } from 'react-router-dom'
import { toggleStatus } from '../../../components/admin/forms.js'
import { Action, PageHeader, Panel, Resource, Rows, Status } from '../../../components/admin/ui.jsx'
import { useResource } from '../../../hooks/useResource.js'
import OrganizationLoginLink from './OrganizationLoginLink.jsx'

const root = '/super-admin'

export default function OrganizationDetails() {
  const { id } = useParams()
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
      </div>}
    </Resource>
  )
}
