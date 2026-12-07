import { optionsFor, pretty } from '../../../components/admin/options.js'
import { Field } from '../../../components/admin/fields.jsx'
import { organizationTypes, statuses, toggleStatus } from '../../../components/admin/forms.js'
import { Action, PageHeader, Pagination, Panel, Resource, Status } from '../../../components/admin/ui.jsx'
import { useList } from '../../../hooks/useResource.js'

const root = '/super-admin/organizations'

export default function OrganizationList() {
  const list = useList('/organizations')
  return (
    <>
      <PageHeader title="Organizations" create={`${root}/new`} action="Create Organization" />
      <Panel className="mb-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field id="search" label="Search" type="search" placeholder="Name or code" value={list.filters.search ?? ''} onChange={(event) => list.setFilter('search', event.target.value)} />
          <Field id="type" label="Type" value={list.filters.type ?? ''} options={optionsFor(organizationTypes, 'All types')} onChange={(event) => list.setFilter('type', event.target.value)} />
          <Field id="status" label="Status" value={list.filters.status ?? ''} options={optionsFor(statuses, 'All statuses')} onChange={(event) => list.setFilter('status', event.target.value)} />
        </div>
      </Panel>
      <Resource resource={list} empty={list.data?.items.length === 0}>
        <div className="grid gap-4 xl:grid-cols-2">
          {list.data?.items.map((item) => <Panel key={item._id}>
            <div className="flex items-start gap-3">
              <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-primary-light font-bold text-primary-dark">
                {item.name.slice(0, 2).toUpperCase()}
                {item.logo && <img src={item.logo} alt="" loading="lazy" referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true }} className="absolute inset-0 size-full object-cover" />}
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-bold wrap-anywhere">{item.name}</h2>
                <p className="text-xs break-all text-secondary">{item.organizationCode}</p>
              </div>
              <Status value={item.status} />
            </div>
            <p className="mt-3 text-sm text-secondary">{pretty(item.type)} · {item.teacherCount} teachers · {item.batchCount} batches</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Action quiet to={`${root}/${item._id}`}>View</Action>
              <Action quiet to={`${root}/${item._id}/edit`}>Edit</Action>
              <Action quiet onClick={() => toggleStatus('/organizations', item, list.retry)}>{item.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</Action>
            </div>
          </Panel>)}
        </div>
      </Resource>
      <Pagination list={list} />
    </>
  )
}
