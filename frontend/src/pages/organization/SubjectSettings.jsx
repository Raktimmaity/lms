import { z } from 'zod'
import { Field } from '../../components/admin/fields.jsx'
import { useSaveForm } from '../../components/admin/forms.js'
import { Action, Panel } from '../../components/admin/ui.jsx'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'

const schema = z.object({ primarySubject: z.string().trim().min(1, 'Enter a primary subject.').max(60) })

export default function SubjectSettings({ path, subject, onSaved, onCancel }) {
  const { register, submit, formState: { errors, isSubmitting } } = useSaveForm({
    schema, defaults: { primarySubject: subject }, path: `${path}/settings`, method: 'patch',
    onSaved, message: 'Primary subject updated.',
  })

  return <section aria-labelledby="subject-title" className="space-y-3">
    <h1 id="subject-title" className="px-1 text-xl font-bold">Primary subject</h1>
    <Panel>
      <form onSubmit={submit} noValidate className="space-y-3">
        <Field label="Primary subject" {...register('primarySubject')} placeholder="e.g. Mathematics" error={errors.primarySubject?.message} />
        {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
        <div className="flex flex-wrap gap-2">
          <div className="min-w-32"><PrimaryButton type="submit" loading={isSubmitting} loadingLabel="Saving…">Save subject</PrimaryButton></div>
          <Action quiet onClick={onCancel}>Cancel</Action>
        </div>
      </form>
    </Panel>
  </section>
}
