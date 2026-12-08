import { ShieldCheck } from 'lucide-react'
import { useEffect } from 'react'
import { useSelector } from 'react-redux'
import { Navigate, useParams } from 'react-router-dom'
import { Resource } from '../../components/admin/ui.jsx'
import LoginForm from '../../components/auth/LoginForm.jsx'
import AuthLayout from '../../layouts/AuthLayout.jsx'
import { useResource } from '../../hooks/useResource.js'
import { homeFor } from '../../store/auth.js'

export default function LoginPage() {
  const { code } = useParams()
  const { user, organizationCode } = useSelector((state) => state.auth)
  const organization = useResource(code ? `/auth/organizations/${encodeURIComponent(code)}` : null)
  const title = organization.data?.name
  useEffect(() => {
    if (!title) return
    const previous = document.title
    document.title = title
    return () => { document.title = previous }
  }, [title])
  if (user && (!code || organizationCode === code)) return <Navigate to={homeFor(user)} replace />

  return (
    <AuthLayout showBrand={!code}>
      {code && <header className="mb-6 w-full max-w-[440px] self-end text-center text-white">
        {organization.data?.logo && <img key={organization.data.logo} src={organization.data.logo} alt=""
          referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true }}
          className="mx-auto mb-3 size-20 rounded-2xl bg-white p-2 object-contain shadow-lg" />}
        <h1 id="login-title" className="text-2xl font-bold tracking-tight wrap-anywhere sm:text-3xl">
          {title ?? 'Organization login'}
        </h1>
      </header>}
      <section aria-labelledby="login-title" className="w-full max-w-[440px] rounded-[1.75rem] border border-white/75 bg-surface p-5 shadow-[0_20px_60px_-22px_rgba(15,23,42,0.34)] min-[360px]:p-6 sm:p-8">
        {!code && <header className="mb-7">
          <h1 id="login-title" className="text-2xl font-bold tracking-tight">Super Admin Login</h1>
          <p className="mt-2 text-sm text-secondary">Teachers and students sign in using their organization’s link.</p>
        </header>}
        <Resource resource={organization}>
          <LoginForm key={code ?? 'admin'} organizationCode={code} />
        </Resource>
        <footer className="mt-6 flex items-center justify-center gap-2 border-t border-border pt-5 text-xs font-medium text-secondary">
          <ShieldCheck aria-hidden="true" className="size-4 text-primary" />
          Secure login
        </footer>
      </section>
    </AuthLayout>
  )
}
