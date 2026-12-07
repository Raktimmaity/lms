import { z } from 'zod'
import { Field } from '../../../components/admin/fields.jsx'
import { useSaveForm } from '../../../components/admin/forms.js'
import { Action, PageHeader, Panel, Resource } from '../../../components/admin/ui.jsx'
import PasswordField from '../../../components/auth/PasswordField.jsx'
import PrimaryButton from '../../../components/common/PrimaryButton.jsx'
import { useCatalog } from '../../../hooks/useResource.js'

const schema = z.object({
  name: z.string().trim().min(1, 'Enter the teacher’s name.').max(120),
  username: z.string().trim().regex(/^[a-z0-9][a-z0-9._-]{2,39}$/i, 'Use 3–40 letters, digits, dots, underscores or hyphens.'),
  email: z.email(),
  primarySubject: z.string().trim().min(1, 'Enter a primary subject.').max(60),
  mobile: z.string().trim().refine((value) => /^\+?\d{7,15}$/.test(value.replace(/[ ()-]/g, '')), 'Enter a valid mobile number.'),
  password: z.string().min(4, 'Use at least 4 characters.').refine(
    (value) => new TextEncoder().encode(value).length <= 72, 'Use at most 72 UTF-8 bytes.',
  ),
  organizationIds: z.array(z.string()).min(1, 'Select an organization.').max(50),
})

export default function CreateTeacher() {
  const organizations = useCatalog('/organizations?status=ACTIVE')
  const { register, submit, formState: { errors, isSubmitting } } = useSaveForm({
    schema, defaults: { name: '', username: '', email: '', mobile: '', password: '', primarySubject: 'English', organizationIds: [] },
    path: '/teachers', redirect: () => '/super-admin/teachers', message: 'Teacher created.',
  })
  const choices = organizations.data?.filter((item) => !item.teacherAccountId) ?? []

  return (
    <>
      <PageHeader title="Create teacher" description="The teacher will change their temporary password on first login." />
      <Resource resource={organizations}>
        <Panel className="max-w-3xl">
          <form onSubmit={submit} noValidate className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" {...register('name')} error={errors.name?.message} />
              <Field label="Primary subject" {...register('primarySubject')} error={errors.primarySubject?.message} />
              <Field label="Username" {...register('username')} error={errors.username?.message} autoComplete="off" />
              <Field label="Email" type="email" {...register('email')} error={errors.email?.message} />
              <Field label="Mobile" type="tel" {...register('mobile')} error={errors.mobile?.message} />
            </div>
            <PasswordField id="temporary-password" label="Temporary password" autoComplete="new-password" {...register('password')} error={errors.password?.message} />
            <fieldset aria-describedby={errors.organizationIds ? 'organizations-error' : undefined}>
              <legend className="text-sm font-semibold">Assigned organizations</legend>
              {choices.length ? choices.map((organization) => (
                <label className="flex min-h-11 items-center gap-3 text-sm" key={organization._id}>
                  <input type="checkbox" value={organization._id} {...register('organizationIds')} className="size-5 accent-primary" />{organization.name}
                </label>
              )) : <p className="mt-2 text-sm text-secondary">All active organizations have a dedicated teacher login or there are none yet.</p>}
              {errors.organizationIds && <p id="organizations-error" className="text-sm text-red-700" role="alert">{errors.organizationIds.message}</p>}
            </fieldset>
            {errors.root && <p className="text-sm text-red-700" role="alert">{errors.root.message}</p>}
            <div className="flex flex-wrap gap-2">
              <div className="min-w-36"><PrimaryButton type="submit" disabled={!choices.length} loading={isSubmitting} loadingLabel="Saving…">Create teacher</PrimaryButton></div>
              <Action quiet to="/super-admin/teachers">Cancel</Action>
            </div>
          </form>
        </Panel>
      </Resource>
    </>
  )
}
