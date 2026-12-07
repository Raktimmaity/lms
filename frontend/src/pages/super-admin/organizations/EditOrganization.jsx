import { useParams } from 'react-router-dom'
import { Resource } from '../../../components/admin/ui.jsx'
import { useResource } from '../../../hooks/useResource.js'
import OrganizationForm from './OrganizationForm.jsx'

export default function EditOrganization() {
  const { id } = useParams()
  const resource = useResource(`/organizations/${id}`)
  return <Resource resource={resource}>{resource.data && <OrganizationForm key={id} item={resource.data} />}</Resource>
}
