import { CircleNotch } from '@phosphor-icons/react'

export function Spinner({ className = 'size-5' }: { className?: string }) {
  return <CircleNotch className={`animate-spin ${className}`} aria-hidden />
}

export function PageSpinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="grid min-h-48 place-items-center text-gray-500" role="status">
      <div className="flex items-center gap-2 text-[15px]">
        <Spinner />
        {label}
      </div>
    </div>
  )
}

/** A grey block standing in for content that is still loading. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-gray-200/80 ${className}`} aria-hidden />
}
