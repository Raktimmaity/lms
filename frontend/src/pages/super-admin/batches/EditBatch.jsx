import { useParams } from 'react-router-dom'
import { Resource } from '../../../components/admin/ui.jsx'
import { useResource } from '../../../hooks/useResource.js'
import BatchForm from './BatchForm.jsx'

export default function EditBatch() {
  const { id } = useParams()
  const resource = useResource(`/batches/${id}`)
  return <Resource resource={resource}>{resource.data && <BatchForm key={id} item={resource.data} />}</Resource>
}
