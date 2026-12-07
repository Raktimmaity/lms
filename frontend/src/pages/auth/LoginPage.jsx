import { ShieldCheck } from 'lucide-react'
import LoginForm from '../../components/auth/LoginForm.jsx'
import AuthLayout from '../../layouts/AuthLayout.jsx'

export default function LoginPage() {
  return (
    <AuthLayout>
      <section aria-labelledby="login-title" className="w-full max-w-[440px] rounded-[1.75rem] border border-white/75 bg-surface p-5 shadow-[0_20px_60px_-22px_rgba(15,23,42,0.34)] min-[360px]:p-6 sm:p-8">
        <header className="mb-7">
          <h1 id="login-title" className="text-2xl font-bold tracking-tight">Login to Your Account</h1>
          <p className="mt-2 text-sm text-secondary">Access your learning dashboard.</p>
        </header>
        <LoginForm />
        <footer className="mt-6 flex items-center justify-center gap-2 border-t border-border pt-5 text-xs font-medium text-secondary">
          <ShieldCheck aria-hidden="true" className="size-4 text-primary" />
          Secure login
        </footer>
      </section>
    </AuthLayout>
  )
}
