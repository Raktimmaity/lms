import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import DeleteDialog from './DeleteDialog.jsx'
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
  { value: 'GRAMMAR_SPECIAL', label: 'Grammar Special' },
  { value: 'PRIVATE', label: 'Private' },
]
const schema = z.object({
  name: z.string().trim().min(1, 'Enter a class type name.').max(60),
  kind: z.enum(['REGULAR', 'GRAMMAR_SPECIAL', 'PRIVATE']),
})

function ClassTypeForm({ path, item, onSaved, onCancel }) {
  const { register, submit, formState: { errors, isSubmitting } } = useSaveForm({
    path: item ? `${path}/${item.endpoint}` : path,
    method: item ? 'patch' : 'post',
    schema: item ? schema.pick({ name: true }) : schema,
    defaults: item ? { name: item.name } : { name: '', kind: 'REGULAR' },
    onSaved, message: item ? 'Class type updated.' : 'Class type added.',
  })
  return <Panel>
    <form onSubmit={submit} noValidate className="space-y-3">
      <Field label="Class type name" {...register('name')} placeholder="e.g. Exam Revision" error={errors.name?.message} />
      {!item && <Field label="Category" {...register('kind')} options={kinds} error={errors.kind?.message} />}
      {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
      <div className="flex flex-wrap gap-2">
        <div className="min-w-32"><PrimaryButton type="submit" loading={isSubmitting} loadingLabel="Saving…">Save class type</PrimaryButton></div>
        <Action quiet onClick={onCancel}>Cancel</Action>
      </div>
    </form>
  </Panel>
}

export default function ClassTypes({ workspacePath, subject, adding, onCloseForm }) {
  const path = `${workspacePath}/class-types`
  const types = useResource(`${path}?includeDefaults=true`)
  const [pendingDeletion, setPendingDeletion] = useState(null)
  const [editing, setEditing] = useState(null)
  const builtIn = [
    { _id: 'REGULAR', name: 'Regular', category: 'Regular' },
    { _id: 'GRAMMAR_SPECIAL', name: subject.toLowerCase() === 'english' ? 'Grammar Special' : 'Special Class', category: 'Special' },
    { _id: 'PRIVATE', name: 'Private', category: 'Invitation only' },
    { _id: 'EXTRA', name: 'Extra', category: 'Extra' },
  ].filter(({ _id }) => types.data?.builtIn.includes(_id))
  const items = [
    ...builtIn.map((item) => ({
      ...item, name: types.data.builtInLabels?.[item._id] ?? item.name, endpoint: `built-in/${item._id}`,
    })),
    ...(types.data?.items ?? []).map((item) => ({
      ...item, endpoint: item._id, category: kinds.find(({ value }) => value === item.kind)?.label,
    })),
  ]

  async function deleteType(item) {
    await request(`${path}/${item.endpoint}`, { method: 'delete' })
    toast.success('Class type removed.')
    types.retry()
  }

  return <section aria-labelledby="class-types-title" className="space-y-3">
    {adding ? <ClassTypeForm path={path} onCancel={onCloseForm} onSaved={() => {
      types.retry()
      onCloseForm()
    }} /> : <Resource resource={types}>
      {items.length ? <ul className="org-class-list">
        {items.map((item) => editing === item._id ? <li key={item._id}>
          <ClassTypeForm path={path} item={item} onCancel={() => setEditing(null)} onSaved={() => {
            setEditing(null)
            types.retry()
          }} />
        </li> : <li key={item._id} className="org-class-row justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold wrap-anywhere">{item.name}</p>
            <p className="text-xs text-secondary">{item.category}</p>
          </div>
          <button type="button" onClick={() => setEditing(item._id)} aria-label={`Edit ${item.name} class type`}
            className="min-h-11 px-2 text-sm font-semibold text-primary hover:underline">Edit</button>
          <button type="button" onClick={() => setPendingDeletion(item)} aria-label={`Delete ${item.name} class type`}
            className="grid size-11 shrink-0 place-items-center rounded-xl bg-transparent text-red-700 hover:text-red-900 focus-visible:outline-red-700">
            <Trash2 size={20} aria-hidden="true" />
          </button>
        </li>)}
      </ul> : <Panel><p className="text-sm text-secondary">Add a class type before creating a class.</p></Panel>}
    </Resource>}
    {pendingDeletion && <DeleteDialog label="Delete class type" onConfirm={() => deleteType(pendingDeletion)} onClose={() => setPendingDeletion(null)}>
      <strong className="text-heading">{pendingDeletion.name}</strong> will be removed from the class type choices. Existing classes will be kept.
    </DeleteDialog>}
  </section>
}
