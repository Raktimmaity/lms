import { optionsFor, recordsFor } from '../../../components/admin/options.js'
import { Trash2 } from 'lucide-react'
import WeeklySchedule from '../../../components/batches/WeeklySchedule.jsx'
import { expandSchedule, groupSchedule } from '../../../components/batches/weeklySchedule.js'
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
    if (!value.schoolName) context.addIssue({ code: 'custom', path: ['schoolName'], message: 'Enter the school name.' })
    return
  }
  for (const issue of z.array(lesson).min(1).safeParse(value.schedule).error?.issues ?? []) {
    context.addIssue({ ...issue, path: ['schedule', ...issue.path] })
  }
  if (value.schedule[0]?.days) {
    let count = 0
    value.schedule.forEach(({ days, startTime, endTime }, index) => {
      count += days.length
      const conflict = value.schedule.slice(0, index).findIndex((other) =>
        startTime < other.endTime && endTime > other.startTime && days.some((day) => other.days.includes(day)))
      const message = !days.length ? 'Select at least one day.' : count > 21 ? 'Choose up to 21 sessions per week.'
        : conflict >= 0 ? `This time overlaps with slot ${conflict + 1}. Choose another day or time.` : null
      if (message) context.addIssue({ code: 'custom', path: ['schedule', index, 'days'], message })
    })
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
}).extend({
  name: z.string().trim().min(1, 'Enter a name.').max(120),
  typeChoice: z.string().min(1, 'Choose a class type.'),
  schedule: z.array(z.object({ days: z.array(z.enum(weekdays)), startTime: z.string(), endTime: z.string() })),
}).superRefine(validateClass)

const roomSchema = workspaceSchema.superRefine((value, context) => {
  if (value.batchType === 'regular' && !value.className) {
    context.addIssue({ code: 'custom', path: ['className'], message: 'Choose a class.' })
  }
})

const root = '/super-admin/batches'
const slot = (weekday = 'MONDAY') => ({ weekday, startTime: '', endTime: '' })

export default function BatchForm({ item, initialOrganization = '', workspace, onSaved, onView, step = 1, onStep }) {
  const isWorkspaceClass = Boolean(workspace)
  const creatingClass = isWorkspaceClass && !item

  const organizations = useCatalog(workspace ? null : '/organizations')
  const workspaceTypes = useResource(workspace ? `/organization/workspaces/${workspace._id}/class-types?includeDefaults=true` : null)

  const category = batchCategory(item)
  const legacy = item && category === 'special' && !item.accessPolicy
    ? item.studentAccess === 'ORGANIZATION' ? 'Existing rule for all enrolled classes.' : item.eligibleClasses?.join(', ') || 'Existing selected class rules.'
    : null
  const initialSchedule = item?.schedule?.length ? item.schedule : [slot()]
  const defaults = {
    organizationId: workspace?._id ?? item?.organizationId?._id ?? initialOrganization,
    name: item?.name ?? '', type: item?.type ?? 'REGULAR',
    typeChoice: item?.classTypeId ?? item?.type ?? 'REGULAR',
    className: item?.className ?? '', board: item?.board ?? '', teacherId: item?.teacherId?._id ?? '',
    schedule: workspace ? groupSchedule(initialSchedule) : initialSchedule,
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

  const { register, control, getValues, setValue, trigger, submit, formState: { errors, isSubmitting } } = useSaveForm({
    defaults, schema: creatingClass ? roomSchema : workspace ? workspaceSchema : schema, method: item ? 'patch' : 'post',
    path: `${workspace ? `/organization/workspaces/${workspace._id}` : ''}/batches${item ? `/${item._id}` : ''}`,
    payload: ({ organizationId, teacherId, typeChoice, status, accessMode, selected_classes, selected_batches,
      selected_students, schoolName, roomClass, roomSection, ...values }) => ({
      ...values,
      ...(creatingClass && values.batchType !== 'regular' && { className: undefined }),
      ...(workspace && { schedule: expandSchedule(values.schedule) }),
      ...(!workspace || !item ? { status: values.batchType === 'private' && item?.privateRoom?.enrollmentStatus !== 'OPEN' ? 'INACTIVE' : status } : {}),
      ...(!workspace && { organizationId, teacherId: teacherId || null }),
      ...(workspace && { classTypeId: typeChoice === 'PRIVATE' || batchTypes.includes(typeChoice) ? null : typeChoice }),
      ...(values.batchType === 'special' && accessMode !== 'legacy' && {
        accessPolicy: {
          mode: accessMode,
          allowedClasses: accessMode === 'selected_classes' ? selected_classes : [],
          allowedBatchIds: accessMode === 'selected_batches' ? selected_batches : [],
          allowedStudentIds: accessMode === 'selected_students' ? selected_students : [],
        },
      }),
      ...(values.batchType === 'private' && {
        schedule: [], privateRoom: { schoolName, ...(!creatingClass && roomClass && { className: roomClass }), section: roomSection },
      }),
      monthlyFee: (!creatingClass || values.batchType === 'regular') && values.batchType !== 'private' && allowsFees(organizationId) ? values.monthlyFee : 0,
    }),
    redirect: (saved) => `${root}/${saved._id}`, onSaved,
    message: workspace ? (item ? 'Class updated.' : 'Room created.') : (item ? 'Batch updated.' : 'Batch created.'),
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
  const needsGrade = creatingClass && selectedCategory === 'regular' && step === 2
  const grades = useResource(needsGrade ? `/organization/workspaces/${workspace._id}/grades` : null)
  const gradeOptions = [{ value: '', label: 'Select a class' }, ...(grades.data ?? []).map((label) => ({ value: label, label }))]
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
      if (workspace) {
        if (current[0].days.length === 1 && current[0].days[0] === 'MONDAY') setValue('schedule.0.days', ['SUNDAY'])
      } else setValue('schedule.0.weekday', 'SUNDAY')
    }
  }
  function selectCategory(value) {
    setValue('batchType', value)
    const kind = value === 'special' ? 'GRAMMAR_SPECIAL' : 'REGULAR'
    setValue('type', kind)
    setValue('typeChoice', kind)
    suggestSunday(kind)
  }
  function chooseRoomType(value) {
    const { kind } = typeChoices.find((choice) => choice.value === value)
    setValue('typeChoice', value)
    setValue('type', kind === 'PRIVATE' ? 'REGULAR' : kind)
    setValue('batchType', kind === 'PRIVATE' ? 'private' : kind === 'REGULAR' ? 'regular' : 'special')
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
  if (creatingClass) builtInTypes.splice(2, 0, { value: 'PRIVATE', label: 'Private' })
  const typeChoices = [
    ...builtInTypes.filter(({ value }) => workspaceTypes.data?.builtIn.includes(value))
      .map(({ value, label }) => ({ value, kind: value, label: workspaceTypes.data.builtInLabels?.[value] ?? label })),
    ...(workspaceTypes.data?.items ?? []).filter(({ kind }) => creatingClass || kind !== 'PRIVATE')
      .map(({ _id, name, kind }) => ({ value: _id, label: name, kind })),
  ]
  const itemType = item?.classTypeId ?? item?.type
  if (itemType && !typeChoices.some(({ value }) => value === itemType)) {
    typeChoices.push({ value: itemType, label: item.classTypeName || builtInTypes.find(({ value }) => value === item.type)?.label })
  }
  const hasSelectedType = typeChoices.some(({ value }) => value === typeChoice)
  const canSave = (!creatingClass && privateBatch) || !workspace || (hasSelectedType && !workspaceTypes.loading && !workspaceTypes.error)
  const stepCount = privateBatch ? 2 : 3
  const hasNext = creatingClass && step < stepCount

  async function advance(event) {
    event.preventDefault()
    if (!canSave) return
    if (step === 1) {
      onStep(2)
      return
    }
    const valid = await trigger(['name', 'typeChoice', 'type', 'className', 'monthlyFee', 'accessMode'], { shouldFocus: true })
    if (valid) onStep(3)
  }
  const eligibleOrganizations = organizations.data?.filter((organization) => organization.status === 'ACTIVE' || organization._id === item?.organizationId?._id)
  const eligibleTeachers = teachers.data?.filter((teacher) => teacher.status === 'ACTIVE') ?? []
  if (item?.teacherId && organizationId === item.organizationId?._id && !eligibleTeachers.some((teacher) => teacher._id === item.teacherId._id)) {
    eligibleTeachers.push(item.teacherId)
  }

  if (creatingClass) {
    if (workspaceTypes.loading || workspaceTypes.error) return <Resource resource={workspaceTypes} />
    if (needsGrade && (grades.loading || grades.error)) return <Resource resource={grades} />
    if (!typeChoices.length || (needsGrade && !grades.data?.length)) {
      return <Panel>
        <p className="mb-3 text-sm">{!typeChoices.length
          ? 'Add a class type before creating a room.'
          : 'Choose the classes you teach before creating a regular room.'}</p>
        {needsGrade && <Action quiet onClick={() => onStep(1)}>Back</Action>}
        <Action onClick={() => onView(!typeChoices.length ? 'class-types' : 'grades')}>
          {!typeChoices.length ? 'Manage class types' : 'Choose classes'}
        </Action>
      </Panel>
    }
  }

  return (
    <>
      {!isWorkspaceClass && <PageHeader title={item ? 'Edit batch' : 'Create batch'} />}
      <Resource resource={organizations}>
        <Panel className="max-w-4xl">
          <form onSubmit={hasNext ? advance : submit} noValidate className="space-y-5">
            {creatingClass && <div className="space-y-2">
              <p role="status" className="text-sm font-semibold text-secondary">Step {step} of {stepCount}</p>
              <div aria-hidden="true" className="flex gap-2">
                {Array.from({ length: stepCount }, (_, index) => (
                  <span key={index} className={`h-1.5 flex-1 rounded-full ${index < step ? 'bg-primary' : 'bg-border'}`} />
                ))}
              </div>
            </div>}
            {creatingClass
              ? step === 1 && <BatchTypeCards roomTypes={typeChoices} value={typeChoice} onChange={chooseRoomType} />
              : <BatchTypeCards value={selectedCategory} onChange={selectCategory} locked={Boolean(item)} />}
            <div hidden={creatingClass && step !== 2} className="space-y-5">
              <div className={creatingClass ? 'grid gap-3' : 'grid gap-4 sm:grid-cols-2'}>
                {creatingClass && <>
                  <h2 className="font-bold">Room details</h2>
                  {selectedCategory === 'regular' && <Field label="Class" options={gradeOptions}
                    {...register('className')} error={errors.className?.message} />}
                </>}
                {!workspace && <Field label="Organization" {...orgField} options={recordsFor(eligibleOrganizations, 'Select organization')} error={errors.organizationId?.message} />}
                <Field label={privateBatch || creatingClass ? 'Room name' : 'Batch name'}
                  placeholder={workspace ? (privateBatch ? 'e.g. Class 8A study group' : 'e.g. Class 8 English') : undefined}
                  {...register('name')} error={errors.name?.message} />
                {!privateBatch && !creatingClass && (workspace
                  ? <Field label="Schedule category" {...typeChoiceField} options={[{ value: '', label: 'Select a class type' }, ...typeChoices]}
                    value={hasSelectedType ? typeChoice : ''} disabled={workspaceTypes.loading}
                    error={errors.typeChoice?.message ?? errors.type?.message} />
                  : <Field label="Schedule category" {...typeField} options={optionsFor(batchTypes)} error={errors.type?.message} />)}
                {!isWorkspaceClass && (!privateBatch || item?.privateRoom?.enrollmentStatus === 'OPEN') && <Field label="Status" {...register('status')} options={optionsFor(statuses)} error={errors.status?.message} />}
                {!workspace && <>
                  {!privateBatch && <Field label={selectedCategory === 'regular' ? 'Board' : 'Board (optional)'} {...register('board')} error={errors.board?.message} />}
                  <Field label="Teacher" disabled={!organizationId || teachers.loading || Boolean(teachers.error)} {...register('teacherId')} options={recordsFor(eligibleTeachers, teachers.loading ? 'Loading teachers…' : 'Unassigned')} error={errors.teacherId?.message} />
                  {!privateBatch && <Field label="Maximum students" type="number" min="1" {...register('maxStudents')} error={errors.maxStudents?.message} />}
                </>}
                {privateBatch ? <>
                  <Field label="School name" placeholder={creatingClass ? 'e.g. Sunrise School' : undefined} {...register('schoolName')} error={errors.schoolName?.message} />
                  {!workspace && <Field label="Academic class (optional)" {...register('roomClass')} error={errors.roomClass?.message} />}
                  <Field label="Section (optional)" placeholder={creatingClass ? 'e.g. A' : undefined} {...register('roomSection')} error={errors.roomSection?.message} />
                </> : !creatingClass && (!workspace || selectedCategory === 'regular') && <Field label={selectedCategory === 'regular' ? 'Academic class' : 'Academic class (optional)'}
                  {...register('className')} error={errors.className?.message} />}
                {!privateBatch && (selectedCategory === 'regular' || item?.monthlyFee > 0) && allowsFees(organizationId) &&
                  <Field label={creatingClass ? 'Monthly fee per student (₹, enter 0 for free)' : 'Monthly fee per student (₹)'} type="number" min="0" step="0.01" {...register('monthlyFee')} error={errors.monthlyFee?.message} />}
              </div>
              {workspace && privateBatch && <div className="rounded-xl border border-border p-3">
                <p className="text-sm font-semibold">Student access · Invitation only</p>
                <p className="mt-1 text-sm text-secondary">Share the private link and passcode from Room details.</p>
              </div>}
              {selectedCategory === 'special' && <SpecialAccessFields creatingClass={creatingClass} register={register} mode={accessMode} selection={selection}
                onSelect={(next) => setValue(accessMode, next)} options={accessOptions} legacy={legacy} errors={errors.accessMode} />}
              {teachers.error && <Resource resource={teachers} />}
              {workspaceTypes.error && <Resource resource={workspaceTypes} />}
              {workspace && !privateBatch && workspaceTypes.data && !typeChoices.length && <p className="text-sm text-secondary">Add a class type in Classes → Class types before creating a class.</p>}
            </div>
            {!privateBatch && isWorkspaceClass && (!creatingClass || step === 3) &&
              <WeeklySchedule control={control} register={register} schedule={schedule} errors={errors.schedule} />}
            {!privateBatch && !workspace && <fieldset className="space-y-3">
              <legend className="font-bold">Weekly schedule <span className="text-xs font-normal text-secondary">(Asia/Kolkata)</span></legend>
              {schedule.fields.map((entry, index) => <div key={entry.id} className="grid grid-cols-2 gap-2 rounded-xl border border-border p-3 sm:items-end sm:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
                <div className="col-span-2 min-w-0 sm:col-span-1">
                  <Field label="Weekday" {...register(`schedule.${index}.weekday`)} options={optionsFor(weekdays)} error={errors.schedule?.[index]?.weekday?.message} />
                </div>
                <Field label="Start time" type="time" {...register(`schedule.${index}.startTime`)} error={errors.schedule?.[index]?.startTime?.message} />
                <Field label="End time" type="time" {...register(`schedule.${index}.endTime`)} error={errors.schedule?.[index]?.endTime?.message} />
                <div className="col-span-2 sm:col-span-1">
                  <Action quiet aria-label={`Remove schedule ${index + 1}`} disabled={schedule.fields.length === 1} onClick={() => schedule.remove(index)}><Trash2 size={17} aria-hidden="true" /></Action>
                </div>
              </div>)}
              <div>
                <Action quiet disabled={schedule.fields.length >= 21} onClick={() => schedule.append(slot(grammar ? 'SUNDAY' : 'MONDAY'))}>Add schedule</Action>
              </div>
            </fieldset>}
            {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
            <div className={creatingClass ? 'flex items-center gap-3' : isWorkspaceClass ? 'grid' : 'flex flex-wrap gap-2'}>
              {creatingClass && step > 1 && <Action quiet disabled={isSubmitting} onClick={() => onStep(step - 1)}>Back</Action>}
              <div className="min-w-36 flex-1">
                <PrimaryButton type="submit" loading={isSubmitting} disabled={!canSave} loadingLabel="Saving…">
                  {hasNext ? 'Next' : isWorkspaceClass ? (item ? 'Update class' : 'Create room') : 'Save batch'}
                </PrimaryButton>
              </div>
              {!isWorkspaceClass && <Action quiet to={item ? `${root}/${item._id}` : root}>Cancel</Action>}
            </div>
          </form>
        </Panel>
      </Resource>
    </>
  )
}
