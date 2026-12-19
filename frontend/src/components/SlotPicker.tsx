import { MoonStars, Sun, SunHorizon, type Icon } from '@phosphor-icons/react'
import { useEffect, useRef } from 'react'
import type { SlotConflict } from '../api/scheduling'
import { addDays, dayOfMonth, formatDay, formatLongDate, formatTime, formatWeekday, puneDate, puneHour } from '../lib/format'
import { Alert, Button, Skeleton } from './ui'

const DAYS_SHOWN = 14

const PARTS: { label: string; from: number; to: number; icon: Icon }[] = [
  { label: 'Morning', icon: SunHorizon, from: 0, to: 12 },
  { label: 'Afternoon', icon: Sun, from: 12, to: 16 },
  { label: 'Evening', icon: MoonStars, from: 16, to: 24 },
]

interface SlotPickerProps {
  date: string
  onDateChange: (date: string) => void
  slots: string[] | null
  loading: boolean
  error: string | null
  selected: string | null
  onSelect: (startsAt: string) => void
  /** Times the server offered after the chosen one was taken. */
  conflict: SlotConflict | null
}

/** Pick a day, then one of the free start times the server returned. It never decides what is free itself. */
export function SlotPicker({ date, onDateChange, slots, loading, error, selected, onSelect, conflict }: SlotPickerProps) {
  const today = puneDate()
  const days = Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(today, i))
  const strip = useRef<HTMLDivElement>(null)

  const suggestions = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (conflict) suggestions.current?.scrollIntoView({ block: 'nearest' })
  }, [conflict])

  useEffect(() => {
    strip.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [date])

  const slotButton = (iso: string) => {
    const active = selected === iso
    const otherDay = puneDate(iso) !== date
    return (
      <button
        key={iso}
        type="button"
        onClick={() => {
          if (otherDay) onDateChange(puneDate(iso))
          onSelect(iso)
        }}
        aria-pressed={active}
        className={`h-11 rounded-lg text-[15px] font-semibold tabular-nums ring-inset transition-[background-color,box-shadow,color,transform] duration-150 ease-snappy active:translate-y-px ${
          active ? 'bg-brand-600 text-white' : 'bg-brand-50 text-brand-800 hover:bg-brand-100'
        }`}
      >
        {otherDay && <span className="block text-xs">{formatDay(iso)}</span>}
        {formatTime(iso)}
      </button>
    )
  }

  return (
    <div>
      <div ref={strip} role="group" aria-label="Day" className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 py-1 [scrollbar-width:thin]">
        {days.map((day, index) => {
          const active = day === date
          return (
            <button
              key={day}
              type="button"
              aria-pressed={active}
              aria-label={formatLongDate(day)}
              onClick={() => onDateChange(day)}
              className={`flex h-16 w-[3.75rem] shrink-0 snap-start flex-col items-center justify-center gap-0.5 rounded-xl ring-inset transition-[background-color,box-shadow,color] duration-150 ${
                active ? 'bg-gray-950 text-white' : 'bg-white text-gray-950 ring-1 ring-gray-200 hover:bg-brand-50 hover:ring-brand-300'
              }`}
            >
              <span className={`text-xs font-semibold ${active ? 'text-brand-100' : 'text-gray-600'}`}>{index === 0 ? 'Today' : formatWeekday(day)}</span>
              <span className="font-display text-[1.375rem] leading-tight font-bold tabular-nums">{dayOfMonth(day)}</span>
            </button>
          )
        })}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-[15px] font-semibold text-gray-950">{formatLongDate(date)}</p>
        <label className="flex items-center gap-2 text-sm text-gray-600">
          Another date
          <input
            type="date"
            min={today}
            value={days.includes(date) ? '' : date}
            onChange={(event) => event.target.value && onDateChange(event.target.value)}
            className="h-9 rounded-lg bg-white px-2 text-sm text-gray-900 shadow-xs ring-1 ring-gray-300 ring-inset focus:ring-2 focus:ring-brand-600 focus:outline-none"
          />
        </label>
      </div>

      {conflict && (
        <div ref={suggestions} className="mt-4">
          <Alert tone="warning" title={conflict.message}>
            <p>Choose another time.</p>
            {conflict.alternatives.length > 0 && (
              <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">{conflict.alternatives.map(slotButton)}</div>
            )}
          </Alert>
        </div>
      )}

      <div className="mt-4">
        {loading ? (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="status" aria-label="Looking for free times">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-11 rounded-lg" />
            ))}
          </div>
        ) : error ? (
          <Alert tone="danger">{error}</Alert>
        ) : !slots || slots.length === 0 ? (
          <Alert tone="info" title="No times available on this day">
            <Button variant="secondary" size="sm" className="mt-2" onClick={() => onDateChange(addDays(date, 1))}>
              Try the next day
            </Button>
          </Alert>
        ) : (
          <div className="space-y-4">
            {PARTS.map(({ label, from, to, icon: TimeIcon }) => {
              const inPart = slots.filter((iso) => puneHour(iso) >= from && puneHour(iso) < to)
              if (inPart.length === 0) return null
              return (
                <div key={label}>
                  <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-gray-700">
                    <TimeIcon className="size-[18px] text-gray-600" aria-hidden />
                    {label}
                  </p>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">{inPart.map(slotButton)}</div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
