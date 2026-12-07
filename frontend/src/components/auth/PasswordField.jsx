import { Eye, EyeOff, LockKeyhole } from 'lucide-react'
import { useState } from 'react'
import FormField from '../common/FormField.jsx'

export default function PasswordField({ autoComplete = 'current-password', ...props }) {
  const [visible, setVisible] = useState(false)
  const VisibilityIcon = visible ? EyeOff : Eye

  return (
    <FormField
      {...props}
      autoComplete={autoComplete}
      icon={LockKeyhole}
      type={visible ? 'text' : 'password'}
      autoCapitalize="none"
      spellCheck={false}
      action={
        <button
          type="button"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-controls={props.id}
          onClick={() => setVisible((current) => !current)}
          className="absolute right-1 grid size-11 cursor-pointer place-items-center rounded-lg text-secondary transition hover:bg-primary-light hover:text-primary-dark focus-visible:outline-offset-0"
        >
          <VisibilityIcon aria-hidden="true" className="size-[1.125rem]" />
        </button>
      }
    />
  )
}
