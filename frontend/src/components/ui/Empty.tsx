import type { Icon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'

export function Empty({ icon: IconFor, title, children, action }: { icon?: Icon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-xl bg-white px-6 py-14 text-center shadow-surface ring-1 ring-gray-200/80">
      {IconFor && (
        <span className="mb-4 grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100">
          <IconFor className="size-6" aria-hidden />
        </span>
      )}
      <p className="font-display text-xl font-semibold text-gray-950">{title}</p>
      {children && <p className="mt-1.5 max-w-sm text-[15px] text-gray-600">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
