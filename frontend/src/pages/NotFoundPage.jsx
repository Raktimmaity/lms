import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import AuthLayout from '../layouts/AuthLayout.jsx'

export default function NotFoundPage() {
  return (
    <AuthLayout>
      <section className="w-full max-w-[440px] rounded-[1.75rem] bg-surface p-6 text-center shadow-xl sm:p-8">
        <p className="text-sm font-bold text-primary-dark">404</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">Page not found</h1>
        <p className="mt-2 text-sm text-secondary">Check the address or return to login.</p>
        <Link to="/login" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-primary-dark hover:bg-primary-light">
          <ArrowLeft aria-hidden="true" className="size-4" />
          Back to login
        </Link>
      </section>
    </AuthLayout>
  )
}
