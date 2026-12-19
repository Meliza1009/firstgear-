import { CheckCircle, Info, Warning, WarningCircle, type Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

export type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'

const TONE: Record<Exclude<Tone, 'neutral'>, { box: string; icon: Icon }> = {
  info: { box: 'border-brand-200 bg-brand-50 text-brand-900', icon: Info },
  success: { box: 'border-emerald-200 bg-emerald-50 text-emerald-900', icon: CheckCircle },
  warning: { box: 'border-amber-300 bg-amber-50 text-amber-900', icon: Warning },
  danger: { box: 'border-red-200 bg-red-50 text-red-900', icon: WarningCircle },
}

export function Alert({ tone = 'info', title, children, className = '' }: { tone?: Exclude<Tone, 'neutral'>; title?: string; children?: ReactNode; className?: string }) {
  const { box, icon: IconFor } = TONE[tone]
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={`flex gap-3 rounded-lg border px-3 py-2.5 text-sm ${box} ${className}`}>
      <IconFor className="mt-0.5 size-5 shrink-0" weight="fill" aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div>{children}</div>}
      </div>
    </div>
  )
}
