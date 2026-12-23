const control = 'min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-base outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30'

export function Field({ label, error, multiline, options, id, name, ...props }) {
  const Element = options ? 'select' : multiline ? 'textarea' : 'input'
  const fieldId = id ?? name
  return (
    <div className="min-w-0">
      <label htmlFor={fieldId} className="mb-1.5 block text-sm font-semibold">{label}</label>
      <Element {...props} id={fieldId} name={name} className={control} aria-invalid={Boolean(error)} aria-describedby={error ? `${fieldId}-error` : props['aria-describedby']}>
        {options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </Element>
      {error && <p id={`${fieldId}-error`} role="alert" className="mt-1 text-sm text-red-700">{error}</p>}
    </div>
  )
}
