import { zodResolver } from '@hookform/resolvers/zod'
import { UserRound } from 'lucide-react'
import { useRef } from 'react'
import { useForm } from 'react-hook-form'
import { useDispatch } from 'react-redux'
import { signIn } from '../../services/api.js'
import { setSession } from '../../store/auth.js'
import FormField from '../common/FormField.jsx'
import PrimaryButton from '../common/PrimaryButton.jsx'
import { loginSchema } from './loginSchema.js'
import PasswordField from './PasswordField.jsx'

export default function LoginForm({ organizationCode, disabled }) {
  const dispatch = useDispatch()
  const submissionPending = useRef(false)
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
  })

  async function submit(event) {
    event.preventDefault()
    if (disabled || submissionPending.current) return

    submissionPending.current = true
    try {
      await handleSubmit(async (values) => {
        try {
          dispatch(setSession(await signIn({ ...values, ...(organizationCode && { organizationCode }) })))
        } catch (error) {
          setError('root', { message: error.message })
        }
      })(event)
    } finally {
      submissionPending.current = false
    }
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-5">
      <FormField
        {...register('identifier')}
        id="login-identifier"
        label="Userid"
        icon={UserRound}
        type="text"
        autoFocus
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        error={errors.identifier?.message}
        required
      />
      <PasswordField
        {...register('password')}
        id="login-password"
        label="Password"
        error={errors.password?.message}
        required
      />
      {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
      <PrimaryButton type="submit" disabled={disabled} loading={isSubmitting} loadingLabel="Signing in…">
        Login
      </PrimaryButton>
    </form>
  )
}
