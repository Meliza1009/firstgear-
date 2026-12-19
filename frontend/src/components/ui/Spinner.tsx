import { CircleNotch } from '@phosphor-icons/react'

export function Spinner({ className = 'size-5' }: { className?: string }) {
  return <CircleNotch className={`animate-spin ${className}`} aria-hidden />
}

export function PageSpinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="grid min-h-48 place-items-center text-slate-500" role="status">
      <div className="flex items-center gap-2 text-sm">
        <Spinner />
        {label}
      </div>
    </div>
  )
}
