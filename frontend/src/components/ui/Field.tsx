import { CaretDown, type Icon } from '@phosphor-icons/react'
import { useId, type ComponentProps, type ReactNode } from 'react'
import type { UseFormRegisterReturn } from 'react-hook-form'

const control =
  'block w-full rounded-[0.625rem] bg-white px-3.5 text-base text-gray-950 shadow-xs ring-1 ring-gray-300 ring-inset transition-shadow duration-200 placeholder:text-gray-500 hover:ring-gray-400 focus:shadow-[0_0_0_4px_var(--color-brand-50)] focus:ring-2 focus:ring-brand-600 focus:outline-none disabled:bg-gray-100 disabled:text-gray-500 aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red-600 sm:text-[15px]'

interface Shared {
  label: string
  error?: string
  hint?: string
}

function Frame({ id, label, error, hint, className = '', children }: Shared & { id: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-[0.9375rem] font-semibold text-gray-900">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-red-700">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-sm text-gray-600">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

const described = (id: string, error?: string, hint?: string) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined)

interface TextFieldProps extends Shared, ComponentProps<'input'> {
  icon?: Icon
  trailing?: ReactNode
}

export function TextField({ label, error, hint, className, icon: IconFor, trailing, ...props }: TextFieldProps) {
  const id = useId()
  return (
    <Frame id={id} label={label} error={error} hint={hint} className={className}>
      <div className="relative">
        {IconFor && <IconFor className="pointer-events-none absolute top-1/2 left-4 size-[1.3125rem] -translate-y-1/2 text-gray-500" aria-hidden />}
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={described(id, error, hint)}
          className={`${control} ${IconFor ? 'h-13 pl-12 sm:text-base' : 'h-11'} ${trailing ? 'pr-13' : ''}`}
          {...props}
        />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
    </Frame>
  )
}

export function SelectField({ label, error, hint, className, children, ...props }: Shared & ComponentProps<'select'>) {
  const id = useId()
  return (
    <Frame id={id} label={label} error={error} hint={hint} className={className}>
      <div className="relative">
        <select id={id} aria-invalid={error ? true : undefined} aria-describedby={described(id, error, hint)} className={`${control} h-11 appearance-none pr-10`} {...props}>
          {children}
        </select>
        <CaretDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-gray-500" aria-hidden />
      </div>
    </Frame>
  )
}

export function TextAreaField({ label, error, hint, className, rows = 3, ...props }: Shared & ComponentProps<'textarea'>) {
  const id = useId()
  return (
    <Frame id={id} label={label} error={error} hint={hint} className={className}>
      <textarea id={id} rows={rows} aria-invalid={error ? true : undefined} aria-describedby={described(id, error, hint)} className={`${control} py-2.5 leading-relaxed`} {...props} />
    </Frame>
  )
}

/** A checkbox as a full-width row that is easy to hit on a phone. */
export function CheckboxField({ label, hint, className = '', ...props }: { label: string; hint?: string } & ComponentProps<'input'>) {
  const id = useId()
  return (
    <label
      htmlFor={id}
      className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-lg bg-white px-3 py-3 ring-1 ring-gray-200 ring-inset transition-colors duration-150 hover:bg-gray-50 has-[:checked]:bg-brand-50 has-[:checked]:ring-brand-300 ${className}`}
    >
      <input id={id} type="checkbox" className="mt-0.5 size-[18px] shrink-0 accent-brand-700" {...props} />
      <span className="text-[15px] leading-snug text-gray-800">
        <span className="font-medium text-gray-900">{label}</span>
        {hint && <span className="mt-0.5 block text-sm text-gray-600">{hint}</span>}
      </span>
    </label>
  )
}

export interface Choice<T extends string> {
  value: T
  label: string
  icon?: Icon
}

/** Radio buttons drawn as a segmented control. Pass the result of react-hook-form's register(). */
export function ChoiceField<T extends string>({ label, choices, input, error, className = '' }: { label: string; choices: Choice<T>[]; input: UseFormRegisterReturn; error?: string; className?: string }) {
  return (
    <fieldset className={className}>
      <legend className="mb-2 block text-[0.9375rem] font-semibold text-gray-900">{label}</legend>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${choices.length}, minmax(0, 1fr))` }}>
        {choices.map(({ value, label: text, icon: IconFor }) => (
          <label key={value} className="relative min-w-0 cursor-pointer">
            <input type="radio" value={value} className="peer sr-only" {...input} />
            <span className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-[0.625rem] bg-white px-1 py-1 text-sm font-semibold sm:min-h-11 sm:flex-row sm:gap-2 sm:text-[15px] text-gray-700 shadow-xs ring-1 ring-gray-300 ring-inset transition-[background-color,box-shadow,color] duration-150 peer-checked:bg-brand-50 peer-checked:text-brand-800 peer-checked:ring-2 peer-checked:ring-brand-600 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-600 hover:bg-gray-50">
              {IconFor && <IconFor className="size-5 shrink-0" aria-hidden />}
              <span className="text-center">{text}</span>
            </span>
          </label>
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-sm text-red-700">
          {error}
        </p>
      )}
    </fieldset>
  )
}
