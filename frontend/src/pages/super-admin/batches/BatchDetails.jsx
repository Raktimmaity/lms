import { pretty } from '../../../components/admin/options.js'
import { useParams } from 'react-router-dom'
import { toggleStatus } from '../../../components/admin/forms.js'
import { Action, PageHeader, Panel, Resource, Rows, Status } from '../../../components/admin/ui.jsx'
import { useResource } from '../../../hooks/useResource.js'

export default function BatchDetails() {
  const { id } = useParams()
  const resource = useResource(`/batches/${id}`)
  const item = resource.data

  return (
    <Resource resource={resource}>
      {item && <>
        <PageHeader title={item.name} description={item.batchCode} create={`/super-admin/batches/${id}/edit`} action="Edit batch" />
        <Panel>
          <Rows values={[
            ['Organization', item.organizationId?.name], ['Type', pretty(item.type)], ['Class', item.className],
            ['Board', item.board], ['Teacher', item.teacherId?.name], ['Status', <Status value={item.status} />],
            ['Capacity', item.maxStudents], ['Timezone', item.timezone],
            ...(item.organizationId?.type === 'SCHOOL' ? [] : [['Monthly fee', new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(item.monthlyFee)]]),
            ...(item.type === 'GRAMMAR_SPECIAL' ? [['Access', pretty(item.studentAccess)], ['Eligible classes', item.eligibleClasses.join(', ')]] : []),
          ]} />
          <h2 className="mt-6 font-bold">Weekly schedule</h2>
          <ul className="mt-2 space-y-1 text-sm">{item.schedule.map((entry, index) => <li key={index}>{pretty(entry.weekday)} · {entry.startTime}–{entry.endTime}</li>)}</ul>
          <div className="mt-5"><Action quiet onClick={() => toggleStatus('/batches', item, resource.retry)}>{item.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</Action></div>
        </Panel>
      </>}
    </Resource>
  )
}
