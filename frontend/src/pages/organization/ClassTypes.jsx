import { Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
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

function DeleteClassTypeDialog({ item, onConfirm, onClose }) {
  const dialog = useRef(null)
  const cancel = useRef(null)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!dialog.current.open) {
      dialog.current.showModal()
      cancel.current.focus()
    }
  }, [])

  async function confirm(event) {
    event.preventDefault()
    if (deleting) return
    setDeleting(true)
    setError('')
    try {
      await onConfirm(item)
      dialog.current?.close()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setDeleting(false)
    }
  }

  return <dialog ref={dialog} onClose={onClose} onCancel={(event) => { if (deleting) event.preventDefault() }}
    aria-labelledby="delete-class-type-title" aria-describedby="delete-class-type-description"
    className="org-delete-dialog m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-red-100 bg-white p-5 text-heading shadow-xl">
    <span className="mb-3 grid size-11 place-items-center rounded-xl bg-red-50 text-red-700">
      <Trash2 size={21} aria-hidden="true" />
    </span>
    <h2 id="delete-class-type-title" className="text-lg font-bold">Delete class type?</h2>
    <p id="delete-class-type-description" className="mt-2 text-sm text-secondary wrap-anywhere">
      <strong className="text-heading">{item.name}</strong> will be removed from the class type choices. Existing classes will be kept.
    </p>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    <form onSubmit={confirm} className="mt-5 flex flex-wrap justify-end gap-2" aria-busy={deleting}>
      <button ref={cancel} type="button" disabled={deleting} onClick={() => dialog.current.close()}
        className="min-h-11 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-background disabled:opacity-60">Cancel</button>
      <button type="submit" disabled={deleting}
        className="min-h-11 rounded-xl bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60">
        {deleting ? 'Deleting…' : 'Delete class type'}
      </button>
    </form>
  </dialog>
}

export default function ClassTypes({ workspacePath, subject, adding, onCloseForm }) {
  const path = `${workspacePath}/class-types`
  const types = useResource(`${path}?includeDefaults=true`)
  const [pendingDeletion, setPendingDeletion] = useState(null)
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
    await request(`${path}/${item.endpoint}`, { method: 'delete' })
    toast.success('Class type removed.')
    types.retry()
  }

  return <section aria-labelledby="class-types-title" className="space-y-3">
    {adding ? <AddClassType path={path} onCancel={onCloseForm} onSaved={() => {
      types.retry()
      onCloseForm()
    }} /> : <Resource resource={types}>
      {items.length ? <ul className="org-class-list">
        {items.map((item) => <li key={item._id} className="org-class-row justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold wrap-anywhere">{item.name}</p>
            <p className="text-xs text-secondary">{item.category}</p>
          </div>
          <button type="button" onClick={() => setPendingDeletion(item)} aria-label={`Delete ${item.name} class type`}
            className="grid size-11 shrink-0 place-items-center rounded-xl bg-transparent text-red-700 hover:text-red-900 focus-visible:outline-red-700">
            <Trash2 size={20} aria-hidden="true" />
          </button>
        </li>)}
      </ul> : <Panel><p className="text-sm text-secondary">Add a class type before creating a class.</p></Panel>}
    </Resource>}
    {pendingDeletion && <DeleteClassTypeDialog item={pendingDeletion} onConfirm={deleteType} onClose={() => setPendingDeletion(null)} />}
  </section>
}
