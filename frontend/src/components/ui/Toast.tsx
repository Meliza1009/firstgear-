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
    setTimeout(() => setItems((current) => current.filter((item) => item.id !== id)), tone === 'error' ? 6000 : 3500)
  }, [])

  const api = useMemo<ToastApi>(() => ({ success: (m) => push('success', m), error: (m) => push('error', m) }), [push])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 lg:bottom-6" aria-live="polite">
        {items.map((item) => (
          <div
            key={item.id}
            className={`pointer-events-auto flex max-w-md animate-toast items-start gap-2 rounded-lg px-4 py-3 text-sm text-white shadow-lg ${item.tone === 'error' ? 'bg-red-700' : 'bg-slate-900'}`}
          >
            {item.tone === 'error' ? <WarningCircle className="mt-0.5 size-5 shrink-0" weight="fill" aria-hidden /> : <CheckCircle className="mt-0.5 size-5 shrink-0" weight="fill" aria-hidden />}
            {item.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
