import type { ComponentProps } from 'react'
import { Spinner } from './Spinner'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const BASE =
  'inline-flex shrink-0 select-none items-center justify-center rounded-[0.625rem] font-semibold whitespace-nowrap transition-[background-color,box-shadow,color,transform] duration-200 ease-snappy active:translate-y-px active:scale-[0.99] disabled:pointer-events-none disabled:opacity-50'

const VARIANT: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white shadow-[0_2px_4px_rgb(25_63_163/0.14)] hover:bg-brand-700 hover:shadow-[0_4px_12px_rgb(25_63_163/0.2)] active:bg-brand-800',
  secondary: 'bg-white text-gray-900 shadow-xs ring-1 ring-gray-300 ring-inset hover:bg-brand-50 hover:text-brand-700 hover:ring-brand-300',
  ghost: 'text-gray-700 hover:bg-gray-900/5 hover:text-gray-900',
  danger: 'bg-red-700 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.14)] hover:bg-red-800',
}

const SIZE: Record<Size, string> = {
  sm: 'h-9 gap-1.5 px-3 text-sm',
  md: 'h-11 gap-2 px-4 text-[15px]',
  lg: 'h-13 gap-2.5 px-5 text-base',
}

/** The same look for a router <Link> that should read as a button. */
export const buttonClass = (variant: Variant = 'primary', size: Size = 'md') => `${BASE} ${VARIANT[variant]} ${SIZE[size]}`

export interface ButtonProps extends ComponentProps<'button'> {
  variant?: Variant
  size?: Size
  loading?: boolean
  block?: boolean
}

export function Button({ variant = 'primary', size = 'md', loading = false, block = false, disabled, className = '', children, type = 'button', ...props }: ButtonProps) {
  return (
    <button type={type} disabled={disabled || loading} aria-busy={loading || undefined} className={`${buttonClass(variant, size)} ${block ? 'w-full' : ''} ${className}`} {...props}>
      {loading && <Spinner className="size-4" />}
      {children}
    </button>
  )
}
