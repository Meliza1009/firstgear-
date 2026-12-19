import { Flask } from '@phosphor-icons/react'
import { useSyncExternalStore } from 'react'
import { sampleWasUsed, subscribeSample } from '../api/sample'

/** Appears once any screen falls back to sample data, so nobody mistakes it for the real thing. */
export function SampleBadge() {
  const used = useSyncExternalStore(subscribeSample, sampleWasUsed)
  if (!used) return null
  return (
    <span
      role="status"
      title="This session includes sample data."
      className="inline-flex items-center gap-1.5 rounded-md bg-orange-50 px-2 py-1.5 text-[13px] font-semibold whitespace-nowrap text-orange-900"
    >
      <Flask className="size-4 shrink-0 max-[350px]:hidden" weight="duotone" aria-hidden />
      <span className="sm:hidden">Sample</span>
      <span className="hidden sm:inline">Sample data</span>
    </span>
  )
}
