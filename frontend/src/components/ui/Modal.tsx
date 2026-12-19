import { X } from '@phosphor-icons/react'
import { useEffect, useRef, type ReactNode } from 'react'
import { Button } from './Button'

function useDialog(open: boolean) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
    document.documentElement.classList.toggle('overflow-hidden', open)
    return () => document.documentElement.classList.remove('overflow-hidden')
  }, [open])
  return ref
}

function CloseButton({ onClose, busy }: { onClose: () => void; busy?: boolean }) {
  return (
    <Button variant="ghost" size="sm" onClick={onClose} className="-mr-2" disabled={busy}>
      <X className="size-4" aria-hidden />
      Close
    </Button>
  )
}

interface ModalProps {
  open: boolean
  busy?: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  wide?: boolean
}

/** A small centred dialog for quick decisions. Built on <dialog>, which traps focus and closes on Escape. */
export function Modal({ open, busy, title, onClose, children, footer, wide = false }: ModalProps) {
  const ref = useDialog(open)
  return (
    <dialog ref={ref} aria-label={title} onCancel={event => { if (busy) event.preventDefault() }} onClose={onClose} className={`m-auto w-[calc(100%-2rem)] bg-transparent p-0 text-gray-900 ${wide ? 'max-w-2xl' : 'max-w-md'}`}>
      {open && (
        <div className="flex max-h-[85dvh] animate-pop-in flex-col rounded-2xl bg-white shadow-pop ring-1 ring-gray-200">
          <header className="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
            <h2 className="font-display text-xl font-semibold text-gray-950">{title}</h2>
            <CloseButton onClose={onClose} busy={busy} />
          </header>
          <div className="overflow-y-auto px-5 pb-5">{children}</div>
          {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-gray-200 bg-gray-50 px-5 py-4 rounded-b-2xl">{footer}</footer>}
        </div>
      )}
    </dialog>
  )
}

interface SheetProps {
  open: boolean
  busy?: boolean
  title: string
  description?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  side?: 'right' | 'left'
  width?: 'md' | 'lg'
}

/** A panel that slides in from the side, for longer forms. Full screen on a phone. */
export function Sheet({ open, busy, title, description, onClose, children, footer, side = 'right', width = 'lg' }: SheetProps) {
  const ref = useDialog(open)
  const position = side === 'right' ? 'ml-auto' : 'mr-auto'
  const maxWidth = width === 'lg' ? 'sm:max-w-[36rem]' : 'sm:max-w-sm'
  return (
    <dialog ref={ref} aria-label={title} onCancel={event => { if (busy) event.preventDefault() }} onClose={onClose} className={`m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-gray-900 ${position} ${maxWidth}`}>
      {open && (
        <div className={`flex h-full flex-col bg-white shadow-pop ${side === 'right' ? 'animate-sheet-right sm:rounded-l-2xl' : 'animate-sheet-left sm:rounded-r-2xl'}`}>
          <header className="flex items-start justify-between gap-3 border-b border-gray-200 px-5 pt-6 pb-5 sm:px-6">
            <div className="min-w-0">
              <h2 className="font-display text-2xl leading-tight font-bold text-gray-950">{title}</h2>
              {description && <p className="mt-1 text-[15px] text-gray-600">{description}</p>}
            </div>
            <CloseButton onClose={onClose} busy={busy} />
          </header>
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-6">{children}</div>
          {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-200 bg-gray-50 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">{footer}</footer>}
        </div>
      )}
    </dialog>
  )
}
