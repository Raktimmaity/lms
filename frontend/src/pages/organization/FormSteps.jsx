import { Check } from 'lucide-react'

export default function FormSteps({ steps, step, heading, label }) {
  const current = steps[step]
  return <div className="mb-4 space-y-5">
    <ol aria-label={label} className="isolate grid" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
      {steps.map(({ label: stepLabel, Icon }, index) => {
        const Symbol = index < step ? Check : Icon
        return <li key={stepLabel} aria-current={index === step ? 'step' : undefined}
          className="relative flex flex-col items-center gap-1.5">
          {index > 0 && <span aria-hidden="true" className={`absolute top-5 -left-1/2 z-0 h-0.5 w-full -translate-y-1/2 ${index <= step ? 'bg-primary' : 'bg-border'}`} />}
          <span className={`relative z-10 grid size-10 place-items-center rounded-full ring-4 ring-background ${index === step
            ? 'bg-primary text-white' : index < step ? 'bg-green-600 text-white' : 'border border-border bg-surface text-secondary'}`}>
            <Symbol size={19} aria-hidden="true" />
          </span>
          <span className={`text-xs font-semibold ${index <= step ? 'text-primary-dark' : 'text-secondary'}`}>{stepLabel}</span>
        </li>
      })}
    </ol>
    <div ref={heading} tabIndex={-1} aria-live="polite" className="outline-none">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xl font-bold tracking-tight">{current.title}</h3>
        <span className="rounded-full bg-primary-light px-2.5 py-1 text-xs font-semibold text-primary-dark">Step {step + 1} of {steps.length}</span>
      </div>
      {current.description && <p className="mt-1 text-sm text-secondary">{current.description}</p>}
    </div>
  </div>
}
