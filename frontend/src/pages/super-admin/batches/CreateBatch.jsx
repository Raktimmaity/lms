import { useSearchParams } from 'react-router-dom'
import BatchForm from './BatchForm.jsx'

export default function CreateBatch() {
  const [query] = useSearchParams()
  return <BatchForm initialOrganization={query.get('organizationId') ?? ''} />
}
