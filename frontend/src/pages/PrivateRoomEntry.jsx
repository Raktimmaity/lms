import { LockKeyhole } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { Panel, Resource } from '../components/admin/ui.jsx'
import { useResource } from '../hooks/useResource.js'

export default function PrivateRoomEntry() {
  const { slug } = useParams()
  const room = useResource(`/room-invitations/${encodeURIComponent(slug)}`)
  return <main className="grid min-h-dvh place-items-center bg-background p-4">
    <Panel className="w-full max-w-sm space-y-3">
      <LockKeyhole className="text-amber-700" aria-hidden="true" />
      <h1 className="text-xl font-bold">Private room invitation</h1>
      <Resource resource={room}>
        <p className="text-sm text-secondary">Your school eligibility must be verified before you can join this room.</p>
      </Resource>
    </Panel>
  </main>
}
