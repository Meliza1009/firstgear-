import { useId, type ComponentProps, type ReactNode } from 'react'

const control =
  'block w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 placeholder:text-slate-400 disabled:bg-slate-100 disabled:text-slate-500 aria-[invalid=true]:border-red-500 sm:text-sm'

interface Shared {
  label: string
  error?: string
  hint?: string
}

function Frame({ id, label, error, hint, className, children }: Shared & { id: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-slate-700">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-sm text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

const described = (id: string, error?: string, hint?: string) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined)

export function TextField({ label, error, hint, className, ...props }: Shared & ComponentProps<'input'>) {
  const id = useId()
  return (
    <Frame id={id} label={label} error={error} hint={hint} className={className}>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={described(id, error, hint)} className={`${control} h-11`} {...props} />
    </Frame>
  )
}

export function SelectField({ label, error, hint, className, children, ...props }: Shared & ComponentProps<'select'>) {
  const id = useId()
  return (
    <Frame id={id} label={label} error={error} hint={hint} className={className}>
      <select id={id} aria-invalid={error ? true : undefined} aria-describedby={described(id, error, hint)} className={`${control} h-11`} {...props}>
        {children}
      </select>
    </Frame>
  )
}

export function TextAreaField({ label, error, hint, className, rows = 3, ...props }: Shared & ComponentProps<'textarea'>) {
  const id = useId()
  return (
    <Frame id={id} label={label} error={error} hint={hint} className={className}>
      <textarea id={id} rows={rows} aria-invalid={error ? true : undefined} aria-describedby={described(id, error, hint)} className={`${control} py-2`} {...props} />
    </Frame>
  )
}

export function CheckboxField({ label, hint, className = '', ...props }: { label: string; hint?: string } & ComponentProps<'input'>) {
  const id = useId()
  return (
    <div className={`flex min-h-11 items-start gap-3 ${className}`}>
      <input id={id} type="checkbox" className="mt-1 size-5 shrink-0 rounded border-slate-300 accent-brand-600" {...props} />
      <label htmlFor={id} className="text-sm text-slate-800">
        <span className="font-medium">{label}</span>
        {hint && <span className="block text-slate-500">{hint}</span>}
      </label>
    </div>
  )
}
