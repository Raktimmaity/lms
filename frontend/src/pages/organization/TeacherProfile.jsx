import { BookOpen, Building2, Camera, ChevronRight, CircleUserRound, LockKeyhole, LogOut, Mail, Pencil, Save } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import toast from 'react-hot-toast'
import { Field } from '../../components/admin/fields.jsx'
import { useSaveForm } from '../../components/admin/forms.js'
import { Action, Panel } from '../../components/admin/ui.jsx'
import { signOut } from '../../services/api.js'

const profileSchema = z.object({
  organizationName: z.string().trim().min(1, 'Enter the organization name.').max(120),
  teacherName: z.string().trim().min(1, 'Enter your name.').max(120),
  email: z.string().trim().pipe(z.union([z.email().max(254), z.literal('')])),
  primarySubject: z.string().trim().min(1, 'Enter a primary subject.').max(60),
})

const logoTypes = ['image/png', 'image/jpeg', 'image/webp']
const maxLogoBytes = 1024 * 1024

export function EditTeacherProfile({ organization, name, email, onSaved }) {
  const [logo, setLogo] = useState(null)
  const [logoError, setLogoError] = useState('')
  const preview = logo?.url
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview) }, [preview])

  const { register, submit, formState: { errors, isSubmitting } } = useSaveForm({
    schema: profileSchema,
    defaults: { organizationName: organization.name, teacherName: name, email: email ?? '', primarySubject: organization.primarySubject || 'English' },
    path: `/organization/workspaces/${organization._id}/profile`,
    method: 'patch',
    onSaved,
    message: 'Profile updated.',
    payload(values) {
      if (!logo) return values
      const data = new FormData()
      data.append('organization', JSON.stringify(values))
      data.append('logoImage', logo.file)
      return data
    },
  })

  function chooseLogo(event) {
    const file = event.currentTarget.files[0]
    if (!file) return
    setLogoError('')
    if (!logoTypes.includes(file.type) || !file.size || file.size > maxLogoBytes) {
      event.currentTarget.value = ''
      setLogoError('Choose a PNG, JPEG, or WebP image up to 1 MB.')
      return
    }
    setLogo({ file, url: URL.createObjectURL(file) })
  }
  return <form onSubmit={logoError ? (event) => event.preventDefault() : submit}
    aria-labelledby="edit-profile-title" noValidate className="space-y-4 pb-20">
    <section aria-labelledby="profile-organization-title" className="overflow-hidden rounded-2xl border border-border bg-surface shadow-sm">
      <div aria-hidden="true" className="org-edit-profile-cover h-28 sm:h-32" />
      <div className="px-4 pb-4">
        <div className="relative -mt-10 w-fit">
          <div className="grid size-24 place-items-center overflow-hidden rounded-full border-4 border-surface bg-primary-light p-2 text-primary-dark shadow-sm">
            {preview || organization.logo ? <img key={preview || organization.logo} src={preview || organization.logo}
              alt={preview ? 'New organization logo preview' : 'Current organization logo'} referrerPolicy="no-referrer"
              className="size-full object-contain" /> : <Building2 size={32} aria-hidden="true" />}
          </div>
          <label className="absolute -right-2 bottom-0 grid size-11 cursor-pointer place-items-center rounded-full border-2 border-surface bg-primary-dark text-white shadow-sm focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-2 has-[:disabled]:cursor-default has-[:disabled]:opacity-60">
            <Camera size={18} aria-hidden="true" />
            <input type="file" aria-label={organization.logo || logo ? 'Change organization logo' : 'Upload organization logo'}
              accept={logoTypes.join(',')} onChange={chooseLogo} disabled={isSubmitting}
              aria-invalid={Boolean(logoError)} aria-describedby={logoError ? 'profile-logo-help profile-logo-error' : 'profile-logo-help'} className="sr-only" />
          </label>
        </div>
        <h2 id="profile-organization-title" className="mt-2 text-xl leading-tight font-bold wrap-anywhere">{organization.name}</h2>
        <p id="profile-logo-help" className="mt-1 text-xs text-secondary">PNG, JPEG, or WebP up to 1 MB.</p>
        {logoError && <p id="profile-logo-error" role="alert" className="mt-1 text-sm text-red-700">{logoError}</p>}
      </div>
    </section>
    <Panel className="space-y-4">
      <h2 className="text-base font-bold">Profile details</h2>
      <div className="grid gap-4">
        <Field label="Teacher name" autoComplete="name" {...register('teacherName')} error={errors.teacherName?.message} />
        <Field label="Organization name" autoComplete="organization" {...register('organizationName')} error={errors.organizationName?.message} />
        <Field label="Email" type="email" autoComplete="email" {...register('email')} error={errors.email?.message} />
        <Field label="Primary subject" {...register('primarySubject')} error={errors.primarySubject?.message} />
      </div>
      {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
    </Panel>
    <footer className="org-form-footer">
      <Action type="submit" disabled={isSubmitting || Boolean(logoError)}>
        <Save size={16} aria-hidden="true" /> {isSubmitting ? 'Saving…' : 'Save profile'}
      </Action>
    </footer>
  </form>
}

export default function TeacherProfile({ name, initials, organization, email, onEdit, onChangePassword }) {
  const logoutDialog = useRef(null)
  const [loggingOut, setLoggingOut] = useState(false)

  async function confirmLogout() {
    setLoggingOut(true)
    try {
      await signOut()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setLoggingOut(false)
    }
  }

  return <section aria-labelledby="teacher-profile-title" className="space-y-4 pt-2">
    <div className="org-profile-hero relative isolate flex min-h-40 items-center gap-4 overflow-hidden rounded-3xl px-5 py-6 text-white">
      <CircleUserRound aria-hidden="true" className="pointer-events-none absolute -right-7 -bottom-16 -z-10 size-52 text-white/15" strokeWidth={1.1} />
      <div aria-hidden="true" className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white/15 text-2xl font-bold ring-1 ring-white/25">
        {initials || <CircleUserRound size={30} />}
      </div>
      <div className="min-w-0">
        <h2 className="text-2xl leading-tight font-bold wrap-anywhere">{name}</h2>
        {organization && <p className="mt-1.5 flex items-center gap-1.5 text-sm text-white/90">
          <Building2 size={15} className="shrink-0" aria-hidden="true" />
          <span className="wrap-anywhere">{organization.name}</span>
        </p>}
      </div>
    </div>
    <Panel className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold">Profile details</h2>
        {organization && <button type="button" onClick={onEdit}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-primary-light px-3 text-sm font-semibold text-primary-dark hover:ring-1 hover:ring-primary">
          <Pencil size={15} aria-hidden="true" /> Edit profile
        </button>}
      </div>
      <dl className="divide-y divide-border">
        {[
          { label: 'Email', value: email || '—', Icon: Mail },
          ...(organization ? [{ label: 'Primary subject', value: organization.primarySubject || 'English', Icon: BookOpen }] : []),
        ].map(({ label, value, Icon }) => <div key={label} className="relative min-h-14 py-3 pl-12">
          <dt className="text-xs font-medium text-secondary">
            <span className="absolute top-1/2 left-0 grid size-9 -translate-y-1/2 place-items-center rounded-xl bg-primary-light text-primary-dark">
              <Icon size={17} aria-hidden="true" />
            </span>
            {label}
          </dt>
          <dd className="text-sm font-semibold wrap-anywhere">{value}</dd>
        </div>)}
      </dl>
    </Panel>
    <Panel className="space-y-2">
      <h2 className="text-base font-bold">Account</h2>
      <div className="divide-y divide-border">
        <button type="button" onClick={onChangePassword}
          className="flex min-h-14 w-full cursor-pointer items-center gap-3 py-2 text-left text-sm font-semibold">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-light text-primary-dark"><LockKeyhole size={18} aria-hidden="true" /></span>
          <span className="flex-1">Change password</span>
          <ChevronRight size={17} className="shrink-0 text-secondary" aria-hidden="true" />
        </button>
        <button type="button" aria-haspopup="dialog" onClick={() => logoutDialog.current.showModal()}
          className="flex min-h-14 w-full cursor-pointer items-center gap-3 py-2 text-left text-sm font-semibold text-red-700">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-red-50 text-red-700"><LogOut size={18} aria-hidden="true" /></span>
          Log out
        </button>
      </div>
    </Panel>
    <dialog ref={logoutDialog} aria-labelledby="teacher-logout-title" aria-describedby="teacher-logout-description"
      onCancel={(event) => { if (loggingOut) event.preventDefault() }}
      className="org-profile-dialog fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-sm rounded-3xl bg-surface p-5 text-heading shadow-xl">
      <h2 id="teacher-logout-title" className="text-lg font-bold">Log out?</h2>
      <p id="teacher-logout-description" className="mt-1 text-sm text-secondary">You’ll need to sign in again to access your teacher dashboard.</p>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" autoFocus disabled={loggingOut} onClick={() => logoutDialog.current.close()}
          className="min-h-11 rounded-xl bg-primary-light px-3 text-sm font-semibold text-primary-dark disabled:opacity-60">Cancel</button>
        <button type="button" disabled={loggingOut} onClick={confirmLogout}
          className="min-h-11 rounded-xl bg-red-700 px-3 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-60">
          {loggingOut ? 'Logging out…' : 'Log out'}
        </button>
      </div>
    </dialog>
  </section>
}
