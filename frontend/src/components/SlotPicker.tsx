import { CaretLeft, CaretRight } from '@phosphor-icons/react'
import { addDays, formatPlainDate, formatTime, puneDate } from '../lib/format'
import { Alert, Spinner } from './ui'

interface SlotPickerProps {
  date: string
  onDateChange: (date: string) => void
  slots: string[] | null
  loading: boolean
  error: string | null
  selected: string | null
  onSelect: (startsAt: string) => void
  /** Times the server offered after the chosen one was taken. */
  alternatives?: string[]
}

const PARTS: { label: string; from: number; to: number }[] = [
  { label: 'Morning', from: 0, to: 12 },
  { label: 'Afternoon', from: 12, to: 16 },
  { label: 'Evening', from: 16, to: 24 },
]

const puneHour = (iso: string) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hour12: false }).format(new Date(iso)))

/** Pick a day, then one of the free start times the server returned. It never decides what is free itself. */
export function SlotPicker({ date, onDateChange, slots, loading, error, selected, onSelect, alternatives }: SlotPickerProps) {
  const today = puneDate()

  const slotButton = (iso: string) => (
    <button
      key={iso}
      type="button"
      onClick={() => onSelect(iso)}
      aria-pressed={selected === iso}
      className={`h-11 rounded-lg border text-sm font-medium transition-colors ${selected === iso ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-800 hover:border-brand-500'}`}
    >
      {formatTime(iso)}
    </button>
  )

  return (
    <div>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => onDateChange(addDays(date, -1))} disabled={date <= today} className="grid size-11 shrink-0 place-items-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40" aria-label="Previous day">
          <CaretLeft className="size-5" aria-hidden />
        </button>
        <label className="min-w-0 flex-1">
          <span className="sr-only">Day</span>
          <input type="date" value={date} min={today} onChange={(e) => e.target.value && onDateChange(e.target.value)} className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base sm:text-sm" />
        </label>
        <button type="button" onClick={() => onDateChange(addDays(date, 1))} className="grid size-11 shrink-0 place-items-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50" aria-label="Next day">
          <CaretRight className="size-5" aria-hidden />
        </button>
      </div>
      <p className="mt-2 text-sm font-medium text-slate-700">{formatPlainDate(date)}</p>

      {alternatives && alternatives.length > 0 && (
        <Alert tone="warning" title="That time has just been taken" className="mt-3">
          <p className="mb-2">These are the nearest free times:</p>
          <div className="grid grid-cols-3 gap-2">{alternatives.map(slotButton)}</div>
        </Alert>
      )}

      <div className="mt-3 min-h-24">
        {loading ? (
          <p className="flex items-center gap-2 text-sm text-slate-500" role="status">
            <Spinner /> Looking for free times
          </p>
        ) : error ? (
          <Alert tone="danger">{error}</Alert>
        ) : !slots || slots.length === 0 ? (
          <Alert tone="info">
            Nothing is free on this day.{' '}
            <button type="button" className="font-semibold underline" onClick={() => onDateChange(addDays(date, 1))}>
              Try the next day
            </button>
          </Alert>
        ) : (
          <div className="space-y-3">
            {PARTS.map(({ label, from, to }) => {
              const inPart = slots.filter((iso) => puneHour(iso) >= from && puneHour(iso) < to)
              if (inPart.length === 0) return null
              return (
                <div key={label}>
                  <p className="mb-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</p>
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
