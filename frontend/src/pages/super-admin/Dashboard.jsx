import { Building2, GraduationCap, Layers3, UsersRound } from 'lucide-react'
import { useSelector } from 'react-redux'
import { Link } from 'react-router-dom'
import { Action, Panel, Resource, Status } from '../../components/admin/ui.jsx'
import { useResource } from '../../hooks/useResource.js'

const root = '/super-admin'
const metrics = [
  ['Total organizations', 'totalOrganizations', Building2],
  ['Total teachers', 'totalTeachers', UsersRound],
  ['Active batches', 'activeBatches', Layers3],
  ['Total students', 'totalStudents', GraduationCap],
]

function Recent({ title, items, path, code }) {
  return (
    <Panel>
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {items.length ? <ul className="divide-y divide-border">{items.map((item) => (
        <li key={item._id}>
          <Link to={`${root}/${path}/${item._id}`} className="flex min-h-14 items-center justify-between gap-2 py-2 hover:text-primary-dark">
            <span className="min-w-0"><span className="block truncate text-sm font-semibold">{item.name}</span><span className="block truncate text-xs text-secondary">{item[code]}</span></span>
            <Status value={item.status} />
          </Link>
        </li>
      ))}</ul> : <p className="text-sm text-secondary">No records yet.</p>}
    </Panel>
  )
}

export default function Dashboard() {
  const name = useSelector((state) => state.auth.user.name)
  const resource = useResource('/super-admin/dashboard')
  const data = resource.data

  return (
    <div className="space-y-5">
      <section className="relative isolate overflow-hidden rounded-3xl bg-linear-to-br from-indigo-brand to-primary-dark p-5 text-white sm:p-8">
        <div aria-hidden="true" className="absolute -top-32 -right-16 -z-10 size-76 rounded-full border-[32px] border-white/10" />
        <h1 className="text-2xl font-bold tracking-tight wrap-anywhere sm:text-4xl">Welcome, {name}</h1>
        <p className="mt-2 text-sm text-white/90">Manage your organizations, teachers and batches.</p>
        <div className="mt-5"><Action to={`${root}/organizations/new`} quiet>Create Organization</Action></div>
      </section>
      <Resource resource={resource}>
        {data && <>
          <div className="grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-4">
            {metrics.map(([label, key, Icon]) => <Panel className="p-3 sm:p-5" key={key}>
              <Icon size={21} className="mb-3 text-primary-dark" aria-hidden="true" />
              <p className="text-2xl font-bold tabular-nums">{data[key]}</p>
              <p className="text-xs text-secondary sm:text-sm">{label}</p>
              {key === 'totalOrganizations' && <p className="mt-1 text-xs text-secondary">{data.activeOrganizations} active · {data.inactiveOrganizations} inactive</p>}
              {key === 'activeBatches' && <p className="mt-1 text-xs text-secondary">{data.totalBatches} total</p>}
            </Panel>)}
          </div>
          <Panel><h2 className="mb-3 text-lg font-bold">Quick actions</h2>
            <div className="flex flex-wrap gap-2">
              <Action quiet to={`${root}/organizations/new`}>Create Organization</Action>
              <Action quiet to={`${root}/teachers/new`}>Add Teacher</Action>
              <Action quiet to={`${root}/batches/new`}>Create Batch</Action>
            </div>
          </Panel>
          <div className="grid gap-4 xl:grid-cols-2">
            <Recent title="Recent organizations" items={data.recentOrganizations} path="organizations" code="organizationCode" />
            <Recent title="Recent batches" items={data.recentBatches} path="batches" code="batchCode" />
          </div>
        </>}
      </Resource>
    </div>
  )
}
