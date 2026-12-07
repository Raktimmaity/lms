import { optionsFor, recordsFor } from '../../../components/admin/options.js'
import { Trash2 } from 'lucide-react'
import { useFieldArray, useWatch } from 'react-hook-form'
import { z } from 'zod'
import { Field } from '../../../components/admin/fields.jsx'
import { batchTypes, statuses, useSaveForm, weekdays } from '../../../components/admin/forms.js'
import { Action, PageHeader, Panel, Resource } from '../../../components/admin/ui.jsx'
import PrimaryButton from '../../../components/common/PrimaryButton.jsx'
import { useCatalog } from '../../../hooks/useResource.js'

const lesson = z.object({
  weekday: z.enum(weekdays),
  startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Choose a start time.'),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Choose an end time.'),
}).refine(({ startTime, endTime }) => startTime < endTime, { path: ['endTime'], message: 'End time must be after start time.' })

const classes = (value) => [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))]
const schema = z.object({
  organizationId: z.string().min(1, 'Choose an organization.'),
  name: z.string().trim().min(1, 'Enter a batch name.').max(120),
  type: z.enum(batchTypes),
  className: z.string().trim().max(80), board: z.string().trim().max(80),
  teacherId: z.string(),
  schedule: z.array(lesson).min(1).max(21),
  eligibleClasses: z.string().max(1000),
  studentAccess: z.enum(['SELECTED_CLASSES', 'ORGANIZATION']),
  monthlyFee: z.coerce.number().min(0).max(1000000),
  maxStudents: z.coerce.number().int().min(1).max(10000),
  status: z.enum(statuses),
}).superRefine((value, context) => {
  if (value.type !== 'GRAMMAR_SPECIAL') {
    for (const field of ['className', 'board']) {
      if (!value[field]) context.addIssue({ code: 'custom', path: [field], message: 'This field is required.' })
    }
  } else if (value.studentAccess === 'SELECTED_CLASSES') {
    const entries = classes(value.eligibleClasses)
    if (!entries.length || entries.length > 30 || entries.some((entry) => entry.length > 80)) {
      context.addIssue({ code: 'custom', path: ['eligibleClasses'], message: 'Enter 1–30 comma-separated class names.' })
    }
  }
})

const root = '/super-admin/batches'
const slot = (weekday = 'MONDAY') => ({ weekday, startTime: '', endTime: '' })

export default function BatchForm({ item, initialOrganization = '' }) {
  const organizations = useCatalog('/organizations')
  const defaults = {
    organizationId: item?.organizationId?._id ?? initialOrganization,
    name: item?.name ?? '', type: item?.type ?? 'REGULAR',
    className: item?.className ?? '', board: item?.board ?? '', teacherId: item?.teacherId?._id ?? '',
    schedule: item?.schedule ?? [slot()], eligibleClasses: item?.eligibleClasses.join(', ') ?? '',
    studentAccess: item?.studentAccess ?? 'SELECTED_CLASSES',
    monthlyFee: item?.monthlyFee ?? 0, maxStudents: item?.maxStudents ?? 20, status: item?.status ?? 'ACTIVE',
  }

  function allowsFees(id) {
    return organizations.data?.some((organization) => organization._id === id && organization.type !== 'SCHOOL')
  }

  const { register, control, getValues, setValue, submit, formState: { errors, isSubmitting } } = useSaveForm({
    defaults, schema, method: item ? 'patch' : 'post',
    path: item ? `/batches/${item._id}` : '/batches',
    payload: (values) => ({
      ...values,
      teacherId: values.teacherId || null,
      eligibleClasses: values.type === 'GRAMMAR_SPECIAL' ? classes(values.eligibleClasses) : [],
      monthlyFee: allowsFees(values.organizationId) ? values.monthlyFee : 0,
    }),
    redirect: (saved) => `${root}/${saved._id}`, message: item ? 'Batch updated.' : 'Batch created.',
  })

  const organizationId = useWatch({ control, name: 'organizationId' })
  const type = useWatch({ control, name: 'type' })
  const studentAccess = useWatch({ control, name: 'studentAccess' })
  const grammar = type === 'GRAMMAR_SPECIAL'
  const schedule = useFieldArray({ name: 'schedule', control })
  const teachers = useCatalog(organizationId && `/teachers?organizationId=${organizationId}&membershipStatus=ACTIVE`)
  const orgField = register('organizationId', {
    onChange: () => setValue('teacherId', ''),
  })
  const typeField = register('type', {
    onChange: (event) => {
      const current = getValues('schedule')
      if (event.target.value === 'GRAMMAR_SPECIAL' && current.length === 1 && !current[0].startTime && !current[0].endTime) {
        setValue('schedule.0.weekday', 'SUNDAY')
      }
    },
  })
  const eligibleOrganizations = organizations.data?.filter((organization) => organization.status === 'ACTIVE' || organization._id === item?.organizationId?._id)
  const eligibleTeachers = teachers.data?.filter((teacher) => teacher.status === 'ACTIVE') ?? []
  if (item?.teacherId && organizationId === item.organizationId?._id && !eligibleTeachers.some((teacher) => teacher._id === item.teacherId._id)) {
    eligibleTeachers.push(item.teacherId)
  }

  return (
    <>
      <PageHeader title={item ? 'Edit batch' : 'Create batch'} />
      <Resource resource={organizations}>
        <Panel className="max-w-4xl">
          <form onSubmit={submit} noValidate className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Organization" {...orgField} options={recordsFor(eligibleOrganizations, 'Select organization')} error={errors.organizationId?.message} />
              <Field label="Batch name" {...register('name')} error={errors.name?.message} />
              <Field label="Batch type" {...typeField} options={optionsFor(batchTypes)} error={errors.type?.message} />
              <Field label="Status" {...register('status')} options={optionsFor(statuses)} error={errors.status?.message} />
              <Field label={grammar ? 'Class (optional)' : 'Class'} {...register('className')} error={errors.className?.message} />
              <Field label={grammar ? 'Board (optional)' : 'Board'} {...register('board')} error={errors.board?.message} />
              <Field label="Teacher" disabled={!organizationId || teachers.loading || Boolean(teachers.error)} {...register('teacherId')} options={recordsFor(eligibleTeachers, teachers.loading ? 'Loading teachers…' : 'Unassigned')} error={errors.teacherId?.message} />
              <Field label="Maximum students" type="number" min="1" {...register('maxStudents')} error={errors.maxStudents?.message} />
              {allowsFees(organizationId) && <Field label="Monthly fee (₹)" type="number" min="0" step="0.01" {...register('monthlyFee')} error={errors.monthlyFee?.message} />}
              {grammar && <>
                <Field label="Student access" {...register('studentAccess')} options={[
                  { value: 'SELECTED_CLASSES', label: 'Selected classes in this organization' },
                  { value: 'ORGANIZATION', label: 'All eligible students in this organization' },
                ]} error={errors.studentAccess?.message} />
                {studentAccess === 'SELECTED_CLASSES' && <Field label="Eligible classes" {...register('eligibleClasses')} placeholder="Class 6, Class 7, Class 8" error={errors.eligibleClasses?.message} />}
              </>}
            </div>
            {teachers.error && <Resource resource={teachers} />}
            <fieldset className="space-y-3">
              <legend className="font-bold">Weekly schedule <span className="text-xs font-normal text-secondary">(Asia/Kolkata)</span></legend>
              {schedule.fields.map((entry, index) => <div key={entry.id} className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
                <Field label="Weekday" {...register(`schedule.${index}.weekday`)} options={optionsFor(weekdays)} error={errors.schedule?.[index]?.weekday?.message} />
                <Field label="Start time" type="time" {...register(`schedule.${index}.startTime`)} error={errors.schedule?.[index]?.startTime?.message} />
                <Field label="End time" type="time" {...register(`schedule.${index}.endTime`)} error={errors.schedule?.[index]?.endTime?.message} />
                <Action quiet aria-label={`Remove schedule ${index + 1}`} disabled={schedule.fields.length === 1} onClick={() => schedule.remove(index)}><Trash2 size={17} aria-hidden="true" /></Action>
              </div>)}
              <Action quiet disabled={schedule.fields.length >= 21} onClick={() => schedule.append(slot(grammar ? 'SUNDAY' : 'MONDAY'))}>Add schedule</Action>
            </fieldset>
            {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
            <div className="flex flex-wrap gap-2">
              <div className="min-w-36"><PrimaryButton type="submit" loading={isSubmitting} loadingLabel="Saving…">Save batch</PrimaryButton></div>
              <Action quiet to={item ? `${root}/${item._id}` : root}>Cancel</Action>
            </div>
          </form>
        </Panel>
      </Resource>
    </>
  )
}
