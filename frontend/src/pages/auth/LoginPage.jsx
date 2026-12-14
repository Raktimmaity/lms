import { LockKeyhole, ShieldCheck, UserCheck } from 'lucide-react'
import { useEffect } from 'react'
import { useSelector } from 'react-redux'
import { Navigate, useParams } from 'react-router-dom'
import { Resource } from '../../components/admin/ui.jsx'
import LoginForm from '../../components/auth/LoginForm.jsx'
import AuthLayout from '../../layouts/AuthLayout.jsx'
import { useResource } from '../../hooks/useResource.js'
import { homeFor } from '../../store/auth.js'

const loginChips = [
  { label: 'Secure login', Icon: ShieldCheck },
  { label: 'Password protected', Icon: LockKeyhole },
  { label: 'Authorized access', Icon: UserCheck },
]

export default function LoginPage() {
  const { code } = useParams()
  const { user, status, organizationCode } = useSelector((state) => state.auth)
  const organization = useResource(code ? `/auth/organizations/${encodeURIComponent(code)}` : null)
  const title = organization.data?.name
  useEffect(() => {
    if (!title) return
    const previous = document.title
    document.title = title
    return () => { document.title = previous }
  }, [title])
  if (user && (!code || organizationCode === code)) return <Navigate to={homeFor(user)} replace />

  const LoginHeading = code ? 'h2' : 'h1'

  return (
    <AuthLayout showBrand={!code}>
      {code && <header className="mb-6 w-full max-w-[440px] self-end text-center text-white">
        {organization.data?.logo && <img key={organization.data.logo} src={organization.data.logo} alt=""
          referrerPolicy="no-referrer" onError={(event) => { event.currentTarget.hidden = true }}
          className="mx-auto mb-3 size-20 rounded-full object-contain" />}
        <h1 className="text-2xl font-bold tracking-tight wrap-anywhere sm:text-3xl">
          {title ?? 'Organization login'}
        </h1>
      </header>}
      <section aria-labelledby="login-title" className="w-full max-w-[440px] rounded-[2.5rem] bg-surface p-5 shadow-[0_20px_60px_-22px_rgba(15,23,42,0.34)] min-[360px]:p-6 sm:p-8">
        <header className="mb-7 text-center">
          <LoginHeading id="login-title" className="text-2xl font-bold tracking-tight">Login</LoginHeading>
          <p className="mt-2 text-sm text-secondary">Login to manage your account</p>
        </header>
        {organization.error ? <Resource resource={organization} />
          : <LoginForm key={code ?? 'admin'} organizationCode={code} disabled={status === 'loading' || organization.loading} />}
        <footer className="mt-6 flex flex-wrap justify-center gap-2 text-xs font-medium text-secondary">
          {loginChips.map(({ label, Icon }) => (
            <span key={label} className="inline-flex items-center gap-1.5 rounded-full bg-background px-3 py-1.5">
              <Icon aria-hidden="true" className="size-4 text-primary" />
              {label}
            </span>
          ))}
        </footer>
      </section>
    </AuthLayout>
  )
}
