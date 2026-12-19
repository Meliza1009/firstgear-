import { CheckCircle, Info, Warning, WarningCircle, type Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

const TONE: Record<Exclude<Tone, 'neutral'>, { box: string; icon: Icon; iconColor: string }> = {
  info: { box: 'bg-brand-50 text-brand-950 ring-brand-200', icon: Info, iconColor: 'text-brand-600' },
  success: { box: 'bg-emerald-50 text-emerald-950 ring-emerald-200', icon: CheckCircle, iconColor: 'text-emerald-700' },
  warning: { box: 'bg-amber-50 text-amber-950 ring-amber-200', icon: Warning, iconColor: 'text-amber-600' },
  danger: { box: 'bg-red-50 text-red-950 ring-red-200', icon: WarningCircle, iconColor: 'text-red-600' },
}

export function Alert({ tone = 'info', title, children, className = '' }: { tone?: Exclude<Tone, 'neutral'>; title?: string; children?: ReactNode; className?: string }) {
  const { box, icon: IconFor, iconColor } = TONE[tone]
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={`flex gap-3 rounded-lg px-3.5 py-3 text-[15px] ring-1 ring-inset ${box} ${className}`}>
      <IconFor className={`mt-0.5 size-5 shrink-0 ${iconColor}`} weight="fill" aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? 'mt-0.5' : ''}>{children}</div>}
      </div>
    </div>
  )
}
