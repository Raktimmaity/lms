import { recordsFor } from '../../../components/admin/options.js'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { useSearchParams } from 'react-router-dom'
import { Field } from '../../../components/admin/fields.jsx'
import { Action, PageHeader, Pagination, Panel, Resource, Status } from '../../../components/admin/ui.jsx'
import { useCatalog, useList } from '../../../hooks/useResource.js'
import { request } from '../../../services/api.js'

function MembershipControls({ teacher, items, assignment, refresh }) {
  const [selected, setSelected] = useState(assignment || '')
  const [pending, setPending] = useState(false)
  const active = new Set(teacher.memberships.filter((entry) => entry.status === 'ACTIVE').map((entry) => entry.organizationId?._id))
  const dedicated = teacher.memberships.some((entry) => entry.organizationId?.teacherAccountId === teacher._id)

  async function update(id, status) {
    setPending(true)
    try {
      await request(`/teachers/${teacher._id}/memberships/${id}`, { method: 'patch', data: { status } })
      toast.success('Membership updated.')
      refresh()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <ul className="my-3 space-y-1">
        {teacher.memberships.map((entry) => (
          <li key={entry._id} className="flex flex-wrap items-center gap-2 border-b border-border py-1 text-sm">
            <span className="min-w-0 flex-1 wrap-anywhere">{entry.organizationId?.name}</span>
            <Status value={entry.status} />
            {entry.status === 'ACTIVE' && !dedicated && <Action quiet disabled={pending} onClick={() => update(entry.organizationId._id, 'INACTIVE')}>Remove</Action>}
          </li>
        ))}
      </ul>
      {!dedicated && <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <Field id={`assignment-${teacher._id}`} label="Assign organization" options={recordsFor(items.filter((item) => !active.has(item._id)), 'Select organization')} value={active.has(selected) ? '' : selected} onChange={(event) => setSelected(event.target.value)} />
        </div>
        <Action disabled={pending || !selected || active.has(selected) || !items.some((item) => item._id === selected)} onClick={() => update(selected, 'ACTIVE')}>Assign</Action>
      </div>}
    </>
  )
}

export default function TeacherList() {
  const [search] = useSearchParams()
  const list = useList('/teachers', { organizationId: search.get('organizationId') ?? '' })
  const organizations = useCatalog('/organizations?status=ACTIVE')
  const assignment = search.get('assign')
  const assignable = organizations.data?.filter((item) => !item.teacherAccountId) ?? []
  const assignedOrganization = assignable.find((item) => item._id === assignment)

  return (
    <>
      <PageHeader title="Teachers" description={assignedOrganization && `Assign a teacher to ${assignedOrganization.name}.`} create="/super-admin/teachers/new" action="Add Teacher" />
      <Panel className="mb-4"><Field id="teacher-search" label="Search teachers" type="search" placeholder="Name or username" value={list.filters.search ?? ''} onChange={(event) => list.setFilter('search', event.target.value)} /></Panel>
      <Resource resource={organizations}>
        <Resource resource={list} empty={list.data?.items.length === 0}>
          <div className="grid gap-4 xl:grid-cols-2">
            {list.data?.items.map((teacher) => <Panel key={teacher._id}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-bold wrap-anywhere">{teacher.name}</h2>
                  <p className="text-sm text-secondary wrap-anywhere">{teacher.username} · {teacher.email}</p>
                  {teacher.primarySubject && <p className="mt-1 text-xs text-secondary wrap-anywhere">
                    {teacher.memberships.find((entry) => entry.organizationId?.teacherAccountId === teacher._id)?.organizationId?.primarySubject ?? teacher.primarySubject}
                  </p>}
                  {teacher.mobile && <p className="mt-1 text-xs text-secondary">{teacher.mobile}</p>}
                </div>
                <Status value={teacher.status} />
              </div>
              <MembershipControls teacher={teacher} items={assignable} assignment={assignedOrganization?._id} refresh={list.retry} />
            </Panel>)}
          </div>
        </Resource>
        <Pagination list={list} />
      </Resource>
    </>
  )
}
