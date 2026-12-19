import type { ComponentProps } from 'react'
import { Spinner } from './Spinner'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
type Size = 'sm' | 'md' | 'lg'

const BASE =
  'inline-flex shrink-0 select-none items-center justify-center rounded-lg font-medium whitespace-nowrap transition-[background-color,box-shadow,color,transform] duration-150 ease-snappy active:translate-y-px disabled:pointer-events-none disabled:opacity-50'

const VARIANT: Record<Variant, string> = {
  primary: 'bg-brand-700 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.14),0_1px_2px_rgb(10_36_28/0.35)] hover:bg-brand-800',
  secondary: 'bg-white text-gray-900 shadow-xs ring-1 ring-gray-300 ring-inset hover:bg-gray-50 hover:ring-gray-400',
  ghost: 'text-gray-700 hover:bg-gray-900/5 hover:text-gray-900',
  danger: 'bg-red-700 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.14)] hover:bg-red-800',
}

const SIZE: Record<Size, string> = {
  sm: 'h-9 gap-1.5 px-3 text-sm',
  md: 'h-10 gap-2 px-4 text-[15px]',
  lg: 'h-12 gap-2 px-5 text-base',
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
