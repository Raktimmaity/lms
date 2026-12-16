import { optionsFor, recordsFor } from '../../../components/admin/options.js'
import { Trash2 } from 'lucide-react'
import { useFieldArray, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Field } from '../../../components/admin/fields.jsx'
import { batchTypes, statuses, useSaveForm, weekdays } from '../../../components/admin/forms.js'
import { Action, PageHeader, Panel, Resource } from '../../../components/admin/ui.jsx'
import PrimaryButton from '../../../components/common/PrimaryButton.jsx'
import { BatchTypeCards, SpecialAccessFields } from '../../../components/batches/BatchTypeFields.jsx'
import { batchCategory } from '../../../components/batches/batchPolicy.js'
import { useCatalog, useResource } from '../../../hooks/useResource.js'

const lesson = z.object({
  weekday: z.enum(weekdays),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Choose a start time.'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Choose an end time.'),
}).refine(({ startTime, endTime }) => startTime < endTime, { path: ['endTime'], message: 'End time must be after start time.' })

const fields = z.object({
  organizationId: z.string().min(1, 'Choose an organization.'),
  name: z.string().trim().min(1, 'Enter a batch name.').max(120),
  type: z.enum(batchTypes),
  batchType: z.enum(['regular', 'special', 'private']),
  accessMode: z.enum(['legacy', 'all_registered', 'selected_classes', 'selected_batches', 'selected_students']),
  selected_classes: z.array(z.string()), selected_batches: z.array(z.string()), selected_students: z.array(z.string()),
  schoolName: z.string().trim().max(120), roomClass: z.string().trim().max(80), roomSection: z.string().trim().max(80),
  className: z.string().trim().max(80), board: z.string().trim().max(80),
  teacherId: z.string(),
  schedule: z.array(z.object({ weekday: z.enum(weekdays), startTime: z.string(), endTime: z.string() })).max(21),
  monthlyFee: z.coerce.number().min(0).max(1000000),
  maxStudents: z.coerce.number().int().min(1).max(10000),
  status: z.enum(statuses),
})

function validateClass(value, context) {
  if (value.batchType === 'private') {
    for (const field of ['schoolName', 'roomClass']) {
      if (!value[field]) context.addIssue({ code: 'custom', path: [field], message: 'This field is required.' })
    }
    return
  }
  for (const issue of z.array(lesson).min(1).safeParse(value.schedule).error?.issues ?? []) {
    context.addIssue({ ...issue, path: ['schedule', ...issue.path] })
  }
  if (value.batchType === 'regular' && 'board' in value) {
    for (const field of ['className', 'board']) {
      if (!value[field]) context.addIssue({ code: 'custom', path: [field], message: 'This field is required.' })
    }
  }
  if (value.batchType === 'special' && value.accessMode.startsWith('selected_') && !value[value.accessMode].length) {
    context.addIssue({ code: 'custom', path: ['accessMode'], message: 'Select at least one eligible option.' })
  }
}

const schema = fields.superRefine(validateClass)
const workspaceSchema = fields.omit({
  board: true, maxStudents: true,
}).extend({ typeChoice: z.string().min(1) }).superRefine(validateClass)

const root = '/super-admin/batches'
const slot = (weekday = 'MONDAY') => ({ weekday, startTime: '', endTime: '' })

export default function BatchForm({ item, initialOrganization = '', workspace, onSaved }) {
  const isWorkspaceClass = Boolean(workspace)
  const organizations = useCatalog(workspace ? null : '/organizations')
  const workspaceTypes = useResource(workspace ? `/organization/workspaces/${workspace._id}/class-types?includeDefaults=true` : null)
  const category = batchCategory(item)
  const legacy = item && category === 'special' && !item.accessPolicy
    ? item.studentAccess === 'ORGANIZATION' ? 'Existing rule for all enrolled classes.' : item.eligibleClasses?.join(', ') || 'Existing selected class rules.'
    : null
  const defaults = {
    organizationId: workspace?._id ?? item?.organizationId?._id ?? initialOrganization,
    name: item?.name ?? '', type: item?.type ?? 'REGULAR',
    typeChoice: item?.classTypeId ?? item?.type ?? 'REGULAR',
    className: item?.className ?? '', board: item?.board ?? '', teacherId: item?.teacherId?._id ?? '',
    schedule: item?.schedule?.length ? item.schedule : [slot()],
    batchType: category, accessMode: item?.accessPolicy?.mode?.startsWith('selected_') || item?.accessPolicy?.mode === 'all_registered'
      ? item.accessPolicy.mode : legacy ? 'legacy' : 'all_registered',
    selected_classes: item?.accessPolicy?.allowedClasses ?? [],
    selected_batches: item?.accessPolicy?.allowedBatchIds ?? [],
    selected_students: item?.accessPolicy?.allowedStudentIds ?? [],
    schoolName: item?.privateRoom?.schoolName ?? '', roomClass: item?.privateRoom?.className ?? '',
    roomSection: item?.privateRoom?.section ?? '',
    monthlyFee: item?.monthlyFee ?? 0, maxStudents: item?.maxStudents ?? 20, status: item?.status ?? 'ACTIVE',
  }

  function allowsFees(id) {
    if (workspace) return workspace.type !== 'SCHOOL'
    return organizations.data?.some((organization) => organization._id === id && organization.type !== 'SCHOOL')
  }

  const { register, control, getValues, setValue, submit, formState: { errors, isSubmitting } } = useSaveForm({
    defaults, schema: workspace ? workspaceSchema : schema, method: item ? 'patch' : 'post',
    path: `${workspace ? `/organization/workspaces/${workspace._id}` : ''}/batches${item ? `/${item._id}` : ''}`,
    payload: ({ organizationId, teacherId, typeChoice, status, accessMode, selected_classes, selected_batches,
      selected_students, schoolName, roomClass, roomSection, ...values }) => ({
      ...values,
      ...(!workspace || !item ? { status } : {}),
      ...(!workspace && { organizationId, teacherId: teacherId || null }),
      ...(workspace && { classTypeId: batchTypes.includes(typeChoice) ? null : typeChoice }),
      ...(values.batchType === 'special' && accessMode !== 'legacy' && {
        accessPolicy: { mode: accessMode, allowedClasses: selected_classes, allowedBatchIds: selected_batches, allowedStudentIds: selected_students },
      }),
      ...(values.batchType === 'private' && {
        schedule: [], privateRoom: { schoolName, className: roomClass, section: roomSection },
      }),
      monthlyFee: values.batchType !== 'private' && allowsFees(organizationId) ? values.monthlyFee : 0,
    }),
    redirect: (saved) => `${root}/${saved._id}`, onSaved,
    message: workspace ? (item ? 'Class updated.' : 'Class created.') : (item ? 'Batch updated.' : 'Batch created.'),
  })

  const organizationId = useWatch({ control, name: 'organizationId' })
  const type = useWatch({ control, name: 'type' })
  const typeChoice = useWatch({ control, name: 'typeChoice' })
  const selectedCategory = useWatch({ control, name: 'batchType' })
  const accessMode = useWatch({ control, name: 'accessMode' })
  const [selectedClasses, selectedBatches, selectedStudents] = useWatch({
    control, name: ['selected_classes', 'selected_batches', 'selected_students'],
  })
  const selection = { selected_classes: selectedClasses, selected_batches: selectedBatches, selected_students: selectedStudents }[accessMode] ?? []
  const privateBatch = selectedCategory === 'private'
  const accessOptions = useResource(selectedCategory === 'special' && accessMode.startsWith('selected_') && organizationId
    ? workspace ? `/organization/workspaces/${organizationId}/batches/access-options` : `/batches/access-options?organizationId=${organizationId}`
    : null)
  const grammar = type === 'GRAMMAR_SPECIAL'
  const schedule = useFieldArray({ name: 'schedule', control })
  const teachers = useCatalog(!workspace && organizationId && `/teachers?organizationId=${organizationId}&membershipStatus=ACTIVE`)
  const orgField = register('organizationId', {
    onChange: () => {
      setValue('teacherId', '')
      for (const field of ['selected_classes', 'selected_batches', 'selected_students']) setValue(field, [])
    },
  })
  function suggestSunday(kind) {
    const current = getValues('schedule')
    if (kind === 'GRAMMAR_SPECIAL' && current.length === 1 && !current[0].startTime && !current[0].endTime) {
      setValue('schedule.0.weekday', 'SUNDAY')
    }
  }
  function selectCategory(value) {
    setValue('batchType', value)
    const kind = value === 'special' ? 'GRAMMAR_SPECIAL' : 'REGULAR'
    setValue('type', kind)
    setValue('typeChoice', kind)
    suggestSunday(kind)
  }
  const typeField = register('type', { onChange: (event) => suggestSunday(event.target.value) })
  const typeChoiceField = register('typeChoice', {
    onChange: (event) => {
      const value = event.target.value
      const kind = workspaceTypes.data?.items.find(({ _id }) => _id === value)?.kind ?? value
      if (value) {
        setValue('type', kind)
        suggestSunday(kind)
      }
    },
  })
  const builtInTypes = optionsFor(batchTypes).map((option) =>
    option.value === 'GRAMMAR_SPECIAL' && (workspace?.primarySubject || 'English').toLowerCase() !== 'english'
      ? { ...option, label: 'Special Class' } : option)
  const typeChoices = [
    ...builtInTypes.filter(({ value }) => workspaceTypes.data?.builtIn.includes(value)),
    ...(workspaceTypes.data?.items ?? []).map(({ _id, name }) => ({ value: _id, label: name })),
  ]
  const itemType = item?.classTypeId ?? item?.type
  if (itemType && !typeChoices.some(({ value }) => value === itemType)) {
    typeChoices.push({ value: itemType, label: item.classTypeName || builtInTypes.find(({ value }) => value === item.type)?.label })
  }
  const hasSelectedType = typeChoices.some(({ value }) => value === typeChoice)
  const canSave = privateBatch || !workspace || (hasSelectedType && !workspaceTypes.loading && !workspaceTypes.error)
  const eligibleOrganizations = organizations.data?.filter((organization) => organization.status === 'ACTIVE' || organization._id === item?.organizationId?._id)
  const eligibleTeachers = teachers.data?.filter((teacher) => teacher.status === 'ACTIVE') ?? []
  if (item?.teacherId && organizationId === item.organizationId?._id && !eligibleTeachers.some((teacher) => teacher._id === item.teacherId._id)) {
    eligibleTeachers.push(item.teacherId)
  }

  return (
    <>
      {!isWorkspaceClass && <PageHeader title={item ? 'Edit batch' : 'Create batch'} />}
      <Resource resource={organizations}>
        <Panel className="max-w-4xl">
          <form onSubmit={submit} noValidate className="space-y-5">
            <BatchTypeCards value={selectedCategory} onChange={selectCategory} locked={Boolean(item)} />
            <div className="grid gap-4 sm:grid-cols-2">
              {!workspace && <Field label="Organization" {...orgField} options={recordsFor(eligibleOrganizations, 'Select organization')} error={errors.organizationId?.message} />}
              <Field label={privateBatch ? 'Room name' : 'Batch name'} placeholder={workspace ? 'e.g. Class 8 English' : undefined}
                {...register('name')} error={errors.name?.message} />
              {!privateBatch && (workspace
                ? <Field label="Schedule category" {...typeChoiceField} options={[{ value: '', label: 'Select a class type' }, ...typeChoices]}
                  value={hasSelectedType ? typeChoice : ''} disabled={workspaceTypes.loading}
                  error={errors.typeChoice?.message ?? errors.type?.message} />
                : <Field label="Schedule category" {...typeField} options={optionsFor(batchTypes)} error={errors.type?.message} />)}
              {!isWorkspaceClass && <Field label="Status" {...register('status')} options={optionsFor(statuses)} error={errors.status?.message} />}
              {!workspace && <>
                {!privateBatch && <Field label={selectedCategory === 'regular' ? 'Board' : 'Board (optional)'} {...register('board')} error={errors.board?.message} />}
                <Field label="Teacher" disabled={!organizationId || teachers.loading || Boolean(teachers.error)} {...register('teacherId')} options={recordsFor(eligibleTeachers, teachers.loading ? 'Loading teachers…' : 'Unassigned')} error={errors.teacherId?.message} />
                {!privateBatch && <Field label="Maximum students" type="number" min="1" {...register('maxStudents')} error={errors.maxStudents?.message} />}
              </>}
              {privateBatch ? <>
                <Field label="School name" {...register('schoolName')} error={errors.schoolName?.message} />
                <Field label="Academic class" {...register('roomClass')} error={errors.roomClass?.message} />
                <Field label="Section (optional)" {...register('roomSection')} error={errors.roomSection?.message} />
              </> : <Field label={selectedCategory === 'regular' ? 'Academic class' : 'Academic class (optional)'}
                {...register('className')} error={errors.className?.message} />}
              {!privateBatch && (selectedCategory === 'regular' || item?.monthlyFee > 0) && allowsFees(organizationId) &&
                <Field label="Monthly fee per student (₹)" type="number" min="0" step="0.01" {...register('monthlyFee')} error={errors.monthlyFee?.message} />}
            </div>
            {selectedCategory === 'special' && <SpecialAccessFields register={register} mode={accessMode} selection={selection}
              onSelect={(next) => setValue(accessMode, next)} options={accessOptions} legacy={legacy} errors={errors.accessMode} />}
            {teachers.error && <Resource resource={teachers} />}
            {workspaceTypes.error && <Resource resource={workspaceTypes} />}
            {workspace && !privateBatch && workspaceTypes.data && !typeChoices.length && <p className="text-sm text-secondary">Add a class type in Classes → Class types before creating a class.</p>}
            {!privateBatch && <fieldset className="space-y-3">
              <legend className="font-bold">Weekly schedule <span className="text-xs font-normal text-secondary">(Asia/Kolkata)</span></legend>
              {schedule.fields.map((entry, index) => <div key={entry.id} className={`grid grid-cols-2 gap-2 rounded-xl border border-border p-3 sm:items-end ${isWorkspaceClass ? '' : 'sm:grid-cols-[repeat(3,minmax(0,1fr))_auto]'}`}>
                <div className={`col-span-2 min-w-0 ${isWorkspaceClass ? 'flex gap-1' : 'sm:col-span-1'}`}>
                  <div className="min-w-0 flex-1">
                    <Field label="Weekday" {...register(`schedule.${index}.weekday`)} options={optionsFor(weekdays)} error={errors.schedule?.[index]?.weekday?.message} />
                  </div>
                  {isWorkspaceClass && <button type="button" aria-label={`Remove schedule ${index + 1}`} disabled={schedule.fields.length === 1}
                    onClick={() => schedule.remove(index)}
                    className="mt-[1.625rem] grid size-11 shrink-0 place-items-center rounded-md bg-transparent text-red-600 hover:text-red-800 focus-visible:outline-2 focus-visible:outline-red-600 disabled:opacity-40">
                    <Trash2 size={20} aria-hidden="true" />
                  </button>}
                </div>
                <Field label="Start time" type="time" {...register(`schedule.${index}.startTime`)} error={errors.schedule?.[index]?.startTime?.message} />
                <Field label="End time" type="time" {...register(`schedule.${index}.endTime`)} error={errors.schedule?.[index]?.endTime?.message} />
                {!isWorkspaceClass && <div className="col-span-2 sm:col-span-1">
                  <Action quiet aria-label={`Remove schedule ${index + 1}`} disabled={schedule.fields.length === 1} onClick={() => schedule.remove(index)}><Trash2 size={17} aria-hidden="true" /></Action>
                </div>}
              </div>)}
              <div className={isWorkspaceClass ? 'grid' : undefined}>
                <Action quiet disabled={schedule.fields.length >= 21} onClick={() => schedule.append(slot(grammar ? 'SUNDAY' : 'MONDAY'))}>Add schedule</Action>
              </div>
            </fieldset>}
            {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
            <div className={isWorkspaceClass ? 'grid' : 'flex flex-wrap gap-2'}>
              <div className="min-w-36"><PrimaryButton type="submit" loading={isSubmitting} disabled={!canSave} loadingLabel="Saving…">{isWorkspaceClass ? (item ? 'Update class' : 'Save class') : 'Save batch'}</PrimaryButton></div>
              {!isWorkspaceClass && <Action quiet to={item ? `${root}/${item._id}` : root}>Cancel</Action>}
            </div>
          </form>
        </Panel>
      </Resource>
    </>
  )
}
