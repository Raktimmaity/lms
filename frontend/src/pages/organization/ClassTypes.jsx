import { useState } from 'react'
import { z } from 'zod'
import { Field } from '../../components/admin/fields.jsx'
import { useSaveForm } from '../../components/admin/forms.js'
import { Action, Panel, Resource } from '../../components/admin/ui.jsx'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { useResource } from '../../hooks/useResource.js'

const kinds = [
  { value: 'REGULAR', label: 'Regular' },
  { value: 'GRAMMAR_SPECIAL', label: 'Special' },
]
const schema = z.object({
  name: z.string().trim().min(1, 'Enter a class type name.').max(60),
  kind: z.enum(['REGULAR', 'GRAMMAR_SPECIAL']),
})

function AddClassType({ path, onSaved, onCancel }) {
  const { register, submit, formState: { errors, isSubmitting } } = useSaveForm({
    path, schema, defaults: { name: '', kind: 'REGULAR' }, onSaved, message: 'Class type added.',
  })
  return <Panel>
    <form onSubmit={submit} noValidate className="space-y-3">
      <Field label="Class type name" {...register('name')} placeholder="e.g. Exam Revision" error={errors.name?.message} />
      <Field label="Category" {...register('kind')} options={kinds} error={errors.kind?.message} />
      {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
      <div className="flex flex-wrap gap-2">
        <div className="min-w-32"><PrimaryButton type="submit" loading={isSubmitting} loadingLabel="Saving…">Save class type</PrimaryButton></div>
        <Action quiet onClick={onCancel}>Cancel</Action>
      </div>
    </form>
  </Panel>
}

export default function ClassTypes({ workspacePath, subject, onCreateClass }) {
  const path = `${workspacePath}/class-types`
  const types = useResource(path)
  const [adding, setAdding] = useState(false)
  const builtIn = [
    { name: 'Regular', category: 'Regular' },
    { name: subject.toLowerCase() === 'english' ? 'Grammar Special' : 'Special Class', category: 'Special' },
    { name: 'Extra', category: 'Extra' },
  ]

  return <section aria-labelledby="class-types-title" className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
      <h1 id="class-types-title" className="text-xl font-bold">{adding ? 'Add class type' : 'Class Types'}</h1>
      {!adding && <div className="flex flex-wrap gap-2">
        <Action onClick={() => setAdding(true)}>Add class type</Action>
        <Action quiet onClick={onCreateClass}>Create class</Action>
      </div>}
    </div>
    {adding ? <AddClassType path={path} onCancel={() => setAdding(false)} onSaved={() => {
      types.retry()
      setAdding(false)
    }} /> : <Resource resource={types}>
      <ul className="org-class-list">
        {builtIn.map(({ name, category }) => <li key={name} className="org-class-row justify-between">
          <span className="text-sm font-semibold">{name}</span><span className="text-xs text-secondary">{category}</span>
        </li>)}
        {types.data?.map(({ _id, name, kind }) => <li key={_id} className="org-class-row justify-between">
          <span className="text-sm font-semibold wrap-anywhere">{name}</span>
          <span className="text-xs text-secondary">{kinds.find(({ value }) => value === kind)?.label}</span>
        </li>)}
      </ul>
    </Resource>}
  </section>
}
