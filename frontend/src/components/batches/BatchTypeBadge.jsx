import { LockKeyhole } from 'lucide-react'
import { batchCategory, batchLabels } from './batchPolicy.js'

const tones = {
  regular: 'bg-blue-100 text-blue-900',
  special: 'bg-violet-100 text-violet-900',
  private: 'bg-amber-100 text-amber-900',
}

export default function BatchTypeBadge({ batch }) {
  const category = batchCategory(batch)
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${tones[category]}`}>
    {category === 'private' && <LockKeyhole size={12} aria-hidden="true" />}
    {batchLabels[category]}
  </span>
}
