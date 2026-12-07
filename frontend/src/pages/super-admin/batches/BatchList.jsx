import { optionsFor, recordsFor, pretty } from '../../../components/admin/options.js'
import { useSearchParams } from 'react-router-dom'
import { Field } from '../../../components/admin/fields.jsx'
import { batchTypes, statuses, toggleStatus } from '../../../components/admin/forms.js'
import { Action, PageHeader, Pagination, Panel, Resource, Status } from '../../../components/admin/ui.jsx'
import { useCatalog, useList } from '../../../hooks/useResource.js'

const root = '/super-admin/batches'

export default function BatchList() {
  const [query] = useSearchParams()
  const list = useList('/batches', { organizationId: query.get('organizationId') ?? '' })
  const organizations = useCatalog('/organizations')
  const filter = (key) => ({ value: list.filters[key] ?? '', onChange: (event) => list.setFilter(key, event.target.value) })

  return (
    <>
      <PageHeader title="Batches" action="Create Batch" create={`${root}/new`} />
      <Panel className="mb-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Field id="batch-search" label="Search" type="search" placeholder="Name or code" {...filter('search')} />
          <Field id="batch-org" label="Organization" options={recordsFor(organizations.data, 'All organizations')} {...filter('organizationId')} />
          <Field id="batch-type" label="Batch type" options={optionsFor(batchTypes, 'All types')} {...filter('type')} />
          <Field id="batch-class" label="Class" placeholder="Any class" {...filter('className')} />
          <Field id="batch-status" label="Status" options={optionsFor(statuses, 'All statuses')} {...filter('status')} />
        </div>
        {organizations.error && <div className="mt-2"><Resource resource={organizations} /></div>}
      </Panel>
      <Resource resource={list} empty={list.data?.items.length === 0}>
        <div className="grid gap-4 xl:grid-cols-2">
          {list.data?.items.map((item) => <Panel key={item._id}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><h2 className="font-bold wrap-anywhere">{item.name}</h2><p className="text-xs text-secondary break-all">{item.batchCode}</p></div>
              <Status value={item.status} />
            </div>
            <p className="mt-3 text-sm text-secondary wrap-anywhere">{item.organizationId?.name} · {pretty(item.type)}{item.className && ` · ${item.className}`}</p>
            <p className="mt-1 text-sm text-secondary wrap-anywhere">{item.teacherId?.name ?? 'Unassigned'}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Action quiet to={`${root}/${item._id}`}>View</Action>
              <Action quiet to={`${root}/${item._id}/edit`}>Edit</Action>
              <Action quiet onClick={() => toggleStatus('/batches', item, list.retry)}>{item.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</Action>
            </div>
          </Panel>)}
        </div>
      </Resource>
      <Pagination list={list} />
    </>
  )
}
