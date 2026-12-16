import { ArrowLeft } from 'lucide-react'
import { useState } from 'react'
import { z } from 'zod'
import { Field } from '../../components/admin/fields.jsx'
import { useSaveForm } from '../../components/admin/forms.js'
import { recordsFor } from '../../components/admin/options.js'
import { Action, Pagination, Panel, Resource } from '../../components/admin/ui.jsx'
import PrimaryButton from '../../components/common/PrimaryButton.jsx'
import { useCatalog, useResource } from '../../hooks/useResource.js'
import { categories } from '../student/categories.js'

const options = Object.entries(categories).map(([value, { title }]) => ({ value, label: title }))
const schema = z.object({
  title: z.string().trim().min(1, 'Enter a title.').max(120),
  category: z.enum(Object.keys(categories)),
  content: z.string().trim().min(1, 'Enter the learning content.').max(5000),
  batchId: z.string(),
})

function PublishContent({ path, onSaved, onCancel }) {
  const classes = useCatalog(`${path}/class-options`)
  const { register, submit, formState: { errors, isSubmitting } } = useSaveForm({
    schema, defaults: { title: '', category: 'PRACTICE', content: '', batchId: '' },
    path: `${path}/learning-content`,
    payload: (values) => ({ ...values, batchId: values.batchId || null }),
    onSaved, message: 'Learning content published.',
  })

  return <Resource resource={classes}>
    <Panel>
      <form onSubmit={submit} noValidate className="space-y-3">
        <Field label="Section" {...register('category')} options={options} error={errors.category?.message} />
        <Field label="Title" {...register('title')} error={errors.title?.message} />
        <Field label="Visible to" {...register('batchId')} options={recordsFor(classes.data, 'All enrolled students')} />
        <Field label="Learning content" multiline rows={5} {...register('content')} error={errors.content?.message} />
        {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
        <div className="flex flex-wrap gap-2">
          <div className="min-w-28"><PrimaryButton type="submit" loading={isSubmitting} loadingLabel="Publishing…">Publish</PrimaryButton></div>
          <Action quiet onClick={onCancel}>Cancel</Action>
        </div>
      </form>
    </Panel>
  </Resource>
}

export default function LearningContent({ path, initiallyAdding = false, onBack, onCloseAdd }) {
  const [adding, setAdding] = useState(initiallyAdding)
  const [page, setPage] = useState(1)
  const resources = useResource(`${path}/learning-content?page=${page}`)

  function closeForm() {
    if (initiallyAdding) onCloseAdd()
    else setAdding(false)
  }

  return <section aria-labelledby="learning-content-title" className="space-y-3">
    <header className="org-workspace-bar flex items-center gap-2">
      <button type="button" className="org-icon-button org-back-button shrink-0"
        aria-label={adding ? 'Back to learning content' : 'Back to More'} onClick={adding ? closeForm : onBack}>
        <ArrowLeft size={23} aria-hidden="true" />
      </button>
      <h1 id="learning-content-title" className="min-w-0 flex-1 font-bold wrap-anywhere">{adding ? 'Publish learning content' : 'Learning content'}</h1>
      {!adding && <Action onClick={() => setAdding(true)}>Add content</Action>}
    </header>
    {adding ? <PublishContent path={path} onCancel={closeForm} onSaved={() => {
      setPage(1)
      resources.retry()
      closeForm()
    }} /> : <>
      <Resource resource={resources}>
        {resources.data?.items.length ? <ul className="org-class-list">
          {resources.data.items.map((item) => <li key={item._id} className="org-class-row">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold wrap-anywhere">{item.title}</p>
              <p className="text-xs text-secondary">{categories[item.category]?.title} · {item.batchId?.name ?? 'All enrolled students'}</p>
            </div>
          </li>)}
        </ul> : <Panel><p className="text-sm text-secondary">No learning content published yet.</p></Panel>}
      </Resource>
      <Pagination list={{ data: resources.data, page, setPage }} />
    </>}
  </section>
}
