import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useDispatch, useSelector } from 'react-redux'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { z } from 'zod'
import PasswordField from '../../components/auth/PasswordField.jsx'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import AuthLayout from '../../layouts/AuthLayout.jsx'
import { request, signOut } from '../../services/api.js'
import { homeFor, setSession } from '../../store/auth.js'

const schema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password.'),
  newPassword: z.string().min(4, 'Use at least 4 characters.').refine(
    (value) => new TextEncoder().encode(value).length <= 72, 'Use at most 72 UTF-8 bytes.',
  ),
  confirm: z.string(),
}).refine((value) => value.newPassword === value.confirm, { path: ['confirm'], message: 'Passwords must match.' })

export function ChangePasswordForm({ onSaved }) {
  const dispatch = useDispatch()
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) })

  async function save({ currentPassword, newPassword }) {
    try {
      const session = await request('/auth/change-password', { method: 'patch', data: { currentPassword, newPassword } })
      dispatch(setSession(session))
      toast.success('Password updated.')
      onSaved(session.user)
    } catch (error) {
      setError('root', { message: error.message })
    }
  }

  return <form onSubmit={handleSubmit(save)} className="space-y-5" noValidate>
    <PasswordField {...register('currentPassword')} id="current-password" label="Current password" error={errors.currentPassword?.message} />
    <PasswordField {...register('newPassword')} id="new-password" label="New password" autoComplete="new-password" error={errors.newPassword?.message} />
    <PasswordField {...register('confirm')} id="confirm-password" label="Confirm password" autoComplete="new-password" error={errors.confirm?.message} />
    {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
    <PrimaryButton type="submit" loading={isSubmitting} loadingLabel="Saving…">Save password</PrimaryButton>
  </form>
}

export default function ChangePassword() {
  const navigate = useNavigate()
  const { user, organizationCode } = useSelector((state) => state.auth)
  if (!user) return <Navigate to={homeFor(user, organizationCode)} replace />

  return (
    <AuthLayout>
      <section className="w-full max-w-[440px] rounded-3xl bg-white p-6 shadow-xl sm:p-8">
        <h1 className="text-2xl font-bold">Change password</h1>
        {user.mustChangePassword && <p className="mt-2 text-sm text-secondary">Choose a new password to continue.</p>}
        <div className="mt-6"><ChangePasswordForm onSaved={(updated) => navigate(homeFor(updated), { replace: true })} /></div>
        <div className="mt-2 text-center">
          {user.mustChangePassword
            ? <button type="button" className="min-h-11 text-sm font-semibold text-primary-dark" onClick={() => signOut().catch((error) => toast.error(error.message))}>Sign out</button>
            : <Link className="inline-flex min-h-11 items-center text-sm font-semibold text-primary-dark" to={homeFor(user)}>Back to dashboard</Link>}
        </div>
      </section>
    </AuthLayout>
  )
}
