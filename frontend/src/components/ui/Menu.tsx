import type { Icon } from '@phosphor-icons/react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

export interface MenuItem {
  label: string
  icon?: Icon
  onSelect: () => void
  tone?: 'danger'
}

interface MenuProps {
  /** Content of the button that opens the menu. Must include visible text. */
  trigger: ReactNode
  triggerClassName: string
  items: MenuItem[]
  header?: ReactNode
  /** Accessible name when the visible trigger text is not enough, e.g. "More actions for Riya Joshi". */
  label?: string
}

/** A dropdown of actions. Closes on Escape, on a click outside and after a choice; arrow keys move between items. */
export function Menu({ trigger, triggerClassName, items, header, label }: MenuProps) {
  const [open, setOpen] = useState(false)
  const wrapper = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    itemRefs.current[0]?.focus()
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  function onMenuKeyDown(event: KeyboardEvent) {
    const list = itemRefs.current.filter((el): el is HTMLButtonElement => el !== null)
    const index = list.indexOf(document.activeElement as HTMLButtonElement)
    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      button.current?.focus()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      list[(index + 1) % list.length]?.focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      list[(index - 1 + list.length) % list.length]?.focus()
    } else if (event.key === 'Tab') {
      setOpen(false)
    }
  }

  return (
    <div ref={wrapper} className="relative">
      <button
        ref={button}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={label}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault()
            setOpen(true)
          }
        }}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {open && (
        <div id={menuId} role="menu" onKeyDown={onMenuKeyDown} className="absolute top-full right-0 z-40 mt-2 w-60 max-w-[calc(100vw-2.5rem)] origin-top-right animate-pop-in rounded-xl bg-white p-1.5 shadow-pop ring-1 ring-gray-200">
          {header && <div className="border-b border-gray-100 px-2.5 pt-1.5 pb-2.5 mb-1">{header}</div>}
          {items.map(({ label: text, icon: IconFor, onSelect, tone }, index) => (
            <button
              key={text}
              ref={(el) => {
                itemRefs.current[index] = el
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                setOpen(false)
                onSelect()
              }}
              className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[15px] font-medium transition-colors duration-100 focus:outline-none ${tone === 'danger' ? 'text-red-700 hover:bg-red-50 focus:bg-red-50' : 'text-gray-800 hover:bg-brand-50 focus:bg-brand-50 focus:text-brand-800'}`}
            >
              {IconFor && <IconFor className="size-[18px] shrink-0" aria-hidden />}
              {text}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
