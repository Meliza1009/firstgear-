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
      title="The server is not connected for everything on this screen yet, so some of what you see is sample data."
      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 text-[13px] font-medium whitespace-nowrap text-amber-900 ring-1 ring-amber-200 ring-inset"
    >
      <Flask className="size-4 shrink-0" weight="duotone" aria-hidden />
      <span className="sm:hidden">Sample</span>
      <span className="hidden sm:inline">Sample data</span>
    </span>
  )
}
