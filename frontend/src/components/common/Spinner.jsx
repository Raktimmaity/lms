import { LoaderCircle } from 'lucide-react'

export default function Spinner() {
  return <LoaderCircle aria-hidden="true" className="size-5 motion-safe:animate-spin" />
}
