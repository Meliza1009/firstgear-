import { useSyncExternalStore } from 'react'
import { sampleWasUsed, subscribeSample } from '../api/sample'

/** Shown as soon as any screen falls back to sample data, so nobody mistakes it for the real thing. */
export function SampleNotice() {
  const used = useSyncExternalStore(subscribeSample, sampleWasUsed)
  if (!used) return null
  return (
    <p className="border-b border-amber-300 bg-amber-100 px-4 py-1.5 text-center text-xs font-medium text-amber-900" role="status">
      Sample data: the server is not connected for everything on this screen yet.
    </p>
  )
}
