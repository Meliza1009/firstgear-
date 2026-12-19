import { Flask } from '@phosphor-icons/react'
import { isDemoSession } from '../api/sample'

export function SampleBadge() {
  if (!isDemoSession()) return null
  return (
    <span
      role="status"
      title="Demo changes reset when you reload this tab."
      className="inline-flex items-center gap-1.5 rounded-md bg-orange-50 px-2 py-1.5 text-[13px] font-semibold whitespace-nowrap text-orange-900"
    >
      <Flask className="size-4 shrink-0 max-[440px]:hidden" weight="duotone" aria-hidden />
      <span className="sm:hidden">Sample</span>
      <span className="hidden sm:inline">Sample data</span>
    </span>
  )
}
