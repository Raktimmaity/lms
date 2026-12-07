import { useState } from 'react'
import toast from 'react-hot-toast'
import { z } from 'zod'
import { Field } from '../../components/admin/fields.jsx'
import { useSaveForm } from '../../components/admin/forms.js'
import { Action, Panel, Resource } from '../../components/admin/ui.jsx'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { useResource } from '../../hooks/useResource.js'
import { request } from '../../services/api.js'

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
  const types = useResource(`${path}?includeDefaults=true`)
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const builtIn = [
    { _id: 'REGULAR', name: 'Regular', category: 'Regular' },
    { _id: 'GRAMMAR_SPECIAL', name: subject.toLowerCase() === 'english' ? 'Grammar Special' : 'Special Class', category: 'Special' },
    { _id: 'EXTRA', name: 'Extra', category: 'Extra' },
  ].filter(({ _id }) => types.data?.builtIn.includes(_id))
  const items = [
    ...builtIn.map((item) => ({ ...item, endpoint: `built-in/${item._id}` })),
    ...(types.data?.items ?? []).map((item) => ({
      ...item, endpoint: item._id, category: kinds.find(({ value }) => value === item.kind)?.label,
    })),
  ]

  async function deleteType(item) {
    if (!window.confirm(`Delete “${item.name}” from class types? Existing classes will be kept.`)) return
    setDeleting(item._id)
    try {
      await request(`${path}/${item.endpoint}`, { method: 'delete' })
      toast.success('Class type removed.')
      types.retry()
    } catch (error) {
      toast.error(error.message)
    } finally {
      setDeleting(null)
    }
  }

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
      {items.length ? <ul className="org-class-list">
        {items.map((item) => <li key={item._id} className="org-class-row justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold wrap-anywhere">{item.name}</p>
            <p className="text-xs text-secondary">{item.category}</p>
          </div>
          <Action quiet disabled={Boolean(deleting)} onClick={() => deleteType(item)} aria-label={`Delete ${item.name} class type`}>Delete</Action>
        </li>)}
      </ul> : <Panel><p className="text-sm text-secondary">Add a class type before creating a class.</p></Panel>}
    </Resource>}
  </section>
}
