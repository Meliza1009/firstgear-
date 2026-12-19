import { CheckCircle, WarningCircle } from '@phosphor-icons/react'
import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { ToastContext, type ToastApi } from './toast-context'

interface ToastItem {
  id: number
  tone: 'success' | 'error'
  message: string
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const nextId = useRef(1)

  const push = useCallback((tone: ToastItem['tone'], message: string) => {
    const id = nextId.current++
    setItems((current) => [...current, { id, tone, message }])
    setTimeout(() => setItems((current) => current.filter((item) => item.id !== id)), tone === 'error' ? 6000 : 4000)
  }, [])

  const api = useMemo<ToastApi>(() => ({ success: (m) => push('success', m), error: (m) => push('error', m) }), [push])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:items-end sm:px-6" aria-live="polite">
        {items.map((item) => (
          <div key={item.id} className="pointer-events-auto flex w-full max-w-sm animate-rise items-start gap-3 rounded-xl bg-gray-900 px-4 py-3 text-[15px] text-white shadow-pop">
            {item.tone === 'error' ? (
              <WarningCircle className="mt-0.5 size-5 shrink-0 text-red-300" weight="fill" aria-hidden />
            ) : (
              <CheckCircle className="mt-0.5 size-5 shrink-0 text-emerald-300" weight="fill" aria-hidden />
            )}
            <span>{item.message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
