import { optionsFor } from '../../../components/admin/options.js'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { Field } from '../../../components/admin/fields.jsx'
import { organizationTypes, statuses, useSaveForm } from '../../../components/admin/forms.js'
import { Action, PageHeader, Panel } from '../../../components/admin/ui.jsx'
import PrimaryButton from '../../../components/common/PrimaryButton.jsx'
import OrganizationLoginLink from './OrganizationLoginLink.jsx'

const schema = z.object({
  name: z.string().trim().min(1, 'Enter an organization name.').max(120),
  primarySubject: z.string().trim().min(1, 'Enter a primary subject.').max(60),
  type: z.enum(organizationTypes),
  status: z.enum(statuses),
  description: z.string().max(2000),
  contactPerson: z.string().max(120),
  email: z.union([z.email(), z.literal('')]),
  mobile: z.string().trim().refine((value) => !value || /^\+?\d{7,15}$/.test(value.replace(/[ ()-]/g, '')), 'Enter a valid mobile number.'),
  address: z.string().max(500),
  logo: z.union([z.url({ protocol: /^https?$/ }).max(500), z.literal('')]),
})

const root = '/super-admin/organizations'
const logoTypes = ['image/png', 'image/jpeg', 'image/webp']
const maxLogoBytes = 1024 * 1024
const createSchema = schema.refine((values) => Boolean(values.mobile), {
  path: ['mobile'], message: 'Enter a mobile number for the organization login.',
})
const fields = [
  { name: 'name', label: 'Organization name' },
  { name: 'primarySubject', label: 'Primary subject' },
  { name: 'type', label: 'Organization type', options: optionsFor(organizationTypes) },
  { name: 'contactPerson', label: 'Contact person' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'mobile', label: 'Mobile', type: 'tel' },
  { name: 'logo', label: 'Logo URL (optional)', type: 'url' },
  { name: 'address', label: 'Address', multiline: true },
  { name: 'description', label: 'Description', multiline: true },
  { name: 'status', label: 'Status', options: optionsFor(statuses) },
]

function CredentialsDialog({ saved, onClose }) {
  const dialog = useRef(null)

  useEffect(() => {
    const element = dialog.current
    if (!element.open) element.showModal()
  }, [])

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="credentials-title" className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-white p-5 text-heading shadow-xl backdrop:bg-heading/50 sm:p-6">
      <h2 id="credentials-title" className="text-xl font-bold">Organization login created</h2>
      <p className="mt-2 text-sm text-secondary wrap-anywhere">{saved.name}</p>
      <dl className="mt-4 space-y-3 rounded-xl bg-background p-4 text-sm">
        <div><dt className="font-medium text-secondary">Login ID</dt><dd className="mt-1 font-mono font-semibold">{saved.credentials.loginId}</dd></div>
        <div><dt className="font-medium text-secondary">Temporary password</dt><dd className="mt-1 font-mono font-semibold">{saved.credentials.temporaryPassword}</dd></div>
      </dl>
      <div className="mt-4"><OrganizationLoginLink code={saved.organizationCode} /></div>
      <p className="mt-3 text-sm text-secondary">Share the link with teachers and students. The temporary password must be changed at first sign-in.</p>
      {saved.status === 'INACTIVE' && <p className="mt-2 text-sm text-secondary">Activate this organization to enable its login.</p>}
      <form method="dialog" className="mt-5 flex justify-end">
        <Action type="submit" autoFocus>View organization</Action>
      </form>
    </dialog>
  )
}

export default function OrganizationForm({ item }) {
  const [saved, setSaved] = useState(null)
  const [logoImage, setLogoImage] = useState(null)
  const [removeLogo, setRemoveLogo] = useState(false)
  const navigate = useNavigate()
  const defaults = Object.fromEntries(fields.map(({ name }) => [name, item?.[name] ?? '']))
  defaults.type ||= 'PRIVATE_TUITION'
  defaults.primarySubject ||= 'English'
  defaults.status ||= 'ACTIVE'
  const { register, submit, setError, clearErrors, formState: { errors, isSubmitting } } = useSaveForm({
    defaults, schema: item ? schema : createSchema, path: item ? `/organizations/${item._id}` : '/organizations', method: item ? 'patch' : 'post',
    redirect: (saved) => `${root}/${saved._id}`, message: item ? 'Organization updated.' : 'Organization created.',
    onSaved: item ? undefined : setSaved,
    payload(values) {
      if (!item) return values
      const { logo, ...changes } = values
      if (logo !== defaults.logo || removeLogo) changes.logo = logo
      if (!logoImage) return changes
      const data = new FormData()
      data.append('organization', JSON.stringify(changes))
      data.append('logoImage', logoImage)
      return data
    },
  })

  function chooseLogo(event) {
    const file = event.currentTarget.files[0]
    clearErrors('logoImage')
    setLogoImage(null)
    if (!file) return
    if (!logoTypes.includes(file.type) || file.size > maxLogoBytes) {
      event.currentTarget.value = ''
      setError('logoImage', { message: 'Choose a PNG, JPEG, or WebP image up to 1 MB.' })
      return
    }
    setLogoImage(file)
    setRemoveLogo(false)
  }

  return (
    <>
      <PageHeader title={item ? 'Edit organization' : 'Create organization'} />
      <Panel className="max-w-3xl">
        <form onSubmit={errors.logoImage ? (event) => event.preventDefault() : submit} noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map(({ name, ...field }) => <Field key={name} {...field} {...register(name)}
              label={name === 'mobile' && !item ? 'Mobile number (organization login ID)' : field.label} error={errors[name]?.message} />)}
          </div>
          {item && <div className="mt-4 space-y-2">
            <label htmlFor="organization-logo-image" className="block text-sm font-medium text-heading">Upload login logo</label>
            {item.uploadedLogo && !removeLogo && <img src={item.uploadedLogo} alt="Current uploaded login logo"
              className="size-16 rounded-lg border border-border bg-white p-1 object-contain" />}
            <input id="organization-logo-image" type="file" accept={logoTypes.join(',')} onChange={chooseLogo}
              disabled={isSubmitting} aria-describedby="organization-logo-help" aria-invalid={Boolean(errors.logoImage)}
              className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-background file:px-3 file:py-2 file:font-medium" />
            <p id="organization-logo-help" className="text-sm text-secondary">PNG, JPEG, or WebP up to 1 MB. The logo appears on this organization’s login page.</p>
            {errors.logoImage && <p className="text-sm text-red-700" role="alert">{errors.logoImage.message}</p>}
            {item.uploadedLogo && !logoImage && <label className="flex items-center gap-2 text-sm text-heading">
              <input type="checkbox" checked={removeLogo} onChange={(event) => setRemoveLogo(event.target.checked)} />
              Remove uploaded logo
            </label>}
          </div>}
          {errors.root && <p className="mt-4 text-sm text-red-700" role="alert">{errors.root.message}</p>}
          <div className="mt-6 flex flex-wrap gap-2">
            <div className="min-w-36"><PrimaryButton type="submit" disabled={Boolean(saved) || Boolean(errors.logoImage)} loading={isSubmitting} loadingLabel="Saving…">Save organization</PrimaryButton></div>
            <Action quiet to={item ? `${root}/${item._id}` : root}>Cancel</Action>
          </div>
        </form>
      </Panel>
      {saved && <CredentialsDialog saved={saved} onClose={() => navigate(`${root}/${saved._id}`)} />}
    </>
  )
}
