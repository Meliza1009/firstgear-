import { CarProfile, Moped, WarningCircle } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import type { SchoolDay } from '../../api/calendar'
import { initials, schoolNow } from '../../lib/format'
import { palette, timeRange, type Entry } from './calendarEntries'

type View = 'instructor' | 'vehicle'
interface Resource {
  id: number | null
  name: string
  note: string
  events: Entry[]
  scooter?: boolean
  shifts?: { start: string; end: string }[]
}

const START = 6
const END = 20
const HOURS = Array.from({ length: END - START }, (_, i) => START + i)
const MINUTES = HOURS.length * 60
function shiftMinute(value: string) {
  const [hour, minute] = value.split(':').map(Number)
  return Math.min(MINUTES, Math.max(0, (hour - START) * 60 + minute))
}
const percent = (minutes: number) => `${minutes / MINUTES * 100}%`

function rowsFor(day: SchoolDay, events: Entry[], view: View) {
  const resources = new Map<number | null, Resource>()
  if (view === 'vehicle') {
    for (const vehicle of day.vehicles) {
      if (vehicle.status === 'inactive') continue
      resources.set(vehicle.id, { id: vehicle.id, name: vehicle.label, note: vehicle.plate, scooter: vehicle.vehicleType === 'scooter', events: [] })
    }
  } else {
    for (const instructor of day.instructors) {
      const shifts = []
      if (instructor.worksMorning) shifts.push(day.shifts.morning)
      if (instructor.worksEvening) shifts.push(day.shifts.evening)
      const note = shifts.length === 2 && shifts[0].end === shifts[1].start
        ? `${shifts[0].start}–${shifts[1].end}`
        : shifts.map(shift => `${shift.start}–${shift.end}`).join(' · ')
      resources.set(instructor.id, { id: instructor.id, name: instructor.fullName, note, shifts, events: [] })
    }
  }

  for (const event of events) {
    const id = view === 'vehicle' ? event.vehicleId : event.instructorId
    if (id === undefined) continue
    // Preserve older bookings when an instructor or vehicle is no longer active.
    if (!resources.has(id)) {
      const label = view === 'vehicle' ? event.lesson?.vehicleLabel ?? event.test?.vehicleLabel : event.lesson?.instructorName
      const name = id == null ? 'Unassigned' : label || event.name
      resources.set(id, { id, name, note: '', events: [] })
    }
    resources.get(id)!.events.push(event)
  }
  return [...resources.values()].sort((a, b) => Number(!!b.events.length) - Number(!!a.events.length))
}

// A flagged booking can overlap the block that caused it. Stack the two without hiding either.
function positions(events: Entry[], opening: number) {
  const ends: number[] = []
  const relative = (stamp: string) => (Date.parse(stamp) - opening) / 60_000
  const blocks = events.flatMap(event => {
    const start = Math.max(0, relative(event.startsAt))
    const end = event.endsAt ? Math.min(MINUTES, relative(event.endsAt)) : MINUTES
    if (end <= start) return []
    const free = ends.findIndex(last => last <= start)
    const line = free < 0 ? ends.length : free
    ends[line] = end
    return [{ event, start, end, line }]
  })
  return { blocks, lines: Math.max(1, ends.length) }
}

const twoDigits = (n: number) => String(n).padStart(2, '0')

export function CalendarGrid({ day, events, view, onSelect }: {
  day: SchoolDay
  events: Entry[]
  view: View
  onSelect: (entry: Entry) => void
}) {
  const rows = rowsFor(day, events, view)
  const opening = Date.parse(`${day.date}T${twoDigits(START)}:00:00+05:30`)
  const grid = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(schoolNow)
  const minute = (now.getTime() - opening) / 60_000

  useEffect(() => {
    const handle = window.setInterval(() => setNow(schoolNow()), 60_000)
    return () => window.clearInterval(handle)
  }, [])

  useEffect(() => {
    // Bring the first occupied time into view on small screens.
    const box = grid.current
    const first = box?.querySelector('button')
    if (box && first && first.getBoundingClientRect().right > box.getBoundingClientRect().right) {
      box.scrollLeft = Math.max(0, first.offsetLeft - 35)
    }
  }, [])

  return (
    <>
      <ul className="flex flex-wrap items-center gap-x-5 gap-y-1.5 border-b border-gray-200 px-5 py-3 text-[13px] font-medium text-gray-600">
        {Object.entries(palette).map(([type, style]) => (
          <li key={type} className="flex items-center gap-1.5"><span aria-hidden className={`size-2 rounded-full ${style.dot}`} />{style.label}</li>
        ))}
        {view === 'instructor' && (
          <li className="flex items-center gap-1.5"><span className="size-3 rounded-sm bg-gray-100 ring-1 ring-gray-200" />Off shift</li>
        )}
      </ul>
      <div ref={grid} role="region" aria-label="Schedule from 6 am to 8 pm, Pune time" tabIndex={0}
        className="max-h-[65dvh] overflow-auto overscroll-x-contain rounded-b-2xl focus-visible:outline-offset-[-2px]">
        <div className="w-full min-w-[70rem]">
          <div className="sticky top-0 z-20 flex h-11 items-center border-b border-gray-200 bg-gray-50 text-[13px] font-semibold tabular-nums text-gray-600">
            <div className="sticky left-0 z-10 flex h-full w-32 shrink-0 items-center border-r border-gray-200 bg-gray-50 px-3 sm:w-46 sm:px-5">
              {view === 'instructor' ? 'Instructor' : 'Vehicle'}
            </div>
            <div className="relative flex flex-1">
              {HOURS.map(h => <span key={h} className="flex-1"><span className={`inline-block ${h === START ? 'pl-1.5' : '-translate-x-1/2'}`}>{twoDigits(h)}:00</span></span>)}
              <span className="absolute right-1.5">{twoDigits(END)}:00</span>
            </div>
          </div>
          {rows.map(({ id, name, note, events: bookings, scooter, shifts }) => {
            const { blocks, lines } = positions(bookings, opening)
            const VehicleIcon = scooter ? Moped : CarProfile
            return (
              <div key={id ?? 'unassigned'} className="flex border-b border-gray-100 last:border-0">
                <div className="sticky left-0 z-10 flex w-32 shrink-0 items-center gap-2.5 border-r border-gray-200 bg-white px-3 sm:w-46 sm:px-4">
                  <span aria-hidden className="hidden size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-[13px] font-bold text-brand-700 sm:grid">
                    {view === 'vehicle' ? <VehicleIcon className="size-5" weight="duotone" /> : initials(name)}
                  </span>
                  <div className="min-w-0">
                    <p title={name} className="line-clamp-2 text-sm leading-tight font-semibold wrap-anywhere text-gray-950">{name}</p>
                    <p className="mt-0.5 font-sign text-xs text-gray-600 tabular-nums">{note}</p>
                  </div>
                </div>
                <div className="relative flex-1" style={{ height: `${lines * 3.125 + 0.75}rem` }}>
                  {shifts && (
                    <div aria-hidden className="absolute inset-0 bg-gray-100/85">
                      {shifts.map(({ start, end }, index) => (
                        <div key={index} className="absolute inset-y-0 bg-white"
                          style={{ left: percent(shiftMinute(start)), width: percent(shiftMinute(end) - shiftMinute(start)) }} />
                      ))}
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-0 flex divide-x divide-gray-200" aria-hidden>
                    {HOURS.map(hour => <div key={hour} className="flex-1"><div className="h-full w-1/2 border-r border-dashed border-gray-100" /></div>)}
                  </div>
                  {minute >= 0 && minute < MINUTES && (
                    <div aria-hidden className="pointer-events-none absolute inset-y-0 z-[1] w-px bg-orange-500" style={{ left: percent(minute) }} />
                  )}
                  {blocks.map(({ event, start, end, line }) => {
                    const description = [event.label, event.name, timeRange(event), event.detail, event.type === 'flagged' && palette.flagged.label].filter(Boolean).join(' · ')
                    const duration = end - start
                    const firstName = event.name.split(' ')[0]
                    const identifier = event.name.match(/\s(\d+)$/)?.[1]
                    const short = identifier ? `#${identifier}` : firstName.length > 6 || duration < 45 || event.type === 'flagged' ? initials(event.name) : firstName
                    const text = event.type === 'block' ? event.label : duration < 100 ? short : event.name
                    return (
                      <button
                        key={event.key}
                        type="button"
                        title={description}
                        aria-label={description}
                        onClick={() => onSelect(event)}
                        style={{ left: percent(start), top: `${0.5 + line * 3.125}rem`, width: `calc(${percent(end - start)} - 2px)` }}
                        className={`absolute flex h-[2.875rem] min-w-1 flex-col justify-center overflow-hidden rounded-md border-l-[3px] px-0.5 text-left font-sign text-[13px] leading-tight transition hover:brightness-95 focus-visible:z-10 ${palette[event.type].color}`}
                      >
                        <span className="flex max-w-full items-center gap-0.5 font-semibold">
                          {event.type === 'flagged' && duration >= 45 && <WarningCircle aria-hidden weight="fill" className="size-3.5 shrink-0" />}
                          <span className="truncate">{text}</span>
                        </span>
                        <span className={`mt-0.5 max-w-full truncate tabular-nums ${duration < 45 ? 'text-[10px]' : 'text-xs'}`}>
                          {event.type === 'block' ? event.detail : `${twoDigits(START + Math.floor(start / 60))}:${twoDigits(Math.floor(start % 60))}`}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
        {!rows.length && <p className="py-10 text-center text-gray-600">{view === 'instructor' ? 'No instructors on file.' : 'No vehicles on file.'}</p>}
      </div>
    </>
  )
}
