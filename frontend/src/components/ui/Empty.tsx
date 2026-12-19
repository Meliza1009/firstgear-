import type { Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

export function Empty({ icon: IconFor, title, children, action }: { icon?: Icon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-xl border border-dashed border-slate-300 bg-white px-4 py-10 text-center">
      {IconFor && <IconFor className="mb-3 size-8 text-slate-400" aria-hidden />}
      <p className="font-medium text-slate-900">{title}</p>
      {children && <p className="mt-1 max-w-sm text-sm text-slate-600">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
