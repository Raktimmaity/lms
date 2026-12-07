export default function FormField({ id, label, icon: Icon, error, action, ...inputProps }) {
  const border = error ? 'border-error' : 'border-border'

  return (
    <div>
      <div className={`group relative flex items-center rounded-full border bg-background transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/25 ${border}`}>
        <Icon aria-hidden="true" className="pointer-events-none absolute left-3.5 size-[1.125rem] text-secondary group-focus-within:text-primary-dark" />
        <input
          {...inputProps}
          id={id}
          placeholder=" "
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`peer min-h-[50px] w-full min-w-0 rounded-full bg-transparent pl-11 text-base outline-none ${action ? 'pr-13' : 'pr-3.5'}`}
        />
        <label
          htmlFor={id}
          className="absolute left-10 top-0 -translate-y-1/2 rounded-sm bg-background px-1 text-xs font-semibold text-secondary transition-all peer-placeholder-shown:group-not-focus-within:top-1/2 peer-placeholder-shown:group-not-focus-within:bg-transparent peer-placeholder-shown:group-not-focus-within:text-base peer-placeholder-shown:group-not-focus-within:font-normal group-focus-within:text-primary-dark motion-reduce:transition-none"
        >
          {label}
        </label>
        {action}
      </div>
      {error && <p id={`${id}-error`} role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  )
}
