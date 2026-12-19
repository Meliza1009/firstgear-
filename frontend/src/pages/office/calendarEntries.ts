import type { CalendarTest, SchoolDay } from '../../api/calendar'
import { formatDayTime, formatTime, puneDate } from '../../lib/format'
import type { Lesson } from '../../types'

export const palette = {
  lesson: { label: 'Lesson', color: 'bg-brand-100 text-brand-950 border-brand-600', dot: 'bg-brand-600' },
  trial: { label: 'Trial', color: 'bg-violet-100 text-violet-950 border-violet-500', dot: 'bg-violet-500' },
  test: { label: 'Driving test', color: 'bg-teal-100 text-teal-950 border-teal-600', dot: 'bg-teal-600' },
  block: { label: 'Unavailable', color: 'bg-gray-200 text-gray-900 border-gray-500', dot: 'bg-gray-500' },
  flagged: { label: 'Needs a new time', color: 'bg-orange-100 text-orange-950 border-orange-600', dot: 'bg-orange-600' },
}

export interface Entry {
  key: string
  type: keyof typeof palette
  label: string
  name: string
  detail: string
  startsAt: string
  endsAt: string | null
  instructorId?: number
  vehicleId?: number | null
  lesson?: Lesson
  test?: CalendarTest
  phone?: string
}

export function lessonEntry(lesson: Lesson, phone?: string): Entry {
  const { id, kind, needsReschedule, learnerName, instructorName, vehicleLabel, instructorId, vehicleId, startsAt, endsAt } = lesson
  return {
    key: `lesson-${id}`,
    type: needsReschedule ? 'flagged' : kind === 'trial' ? 'trial' : 'lesson',
    label: kind === 'trial' ? 'Trial lesson' : kind === 'extra' ? 'Extra lesson' : 'Lesson',
    name: learnerName, detail: `${instructorName} · ${vehicleLabel}`,
    startsAt, endsAt, instructorId, vehicleId, lesson, phone,
  }
}

export function testEntry(test: CalendarTest): Entry {
  return {
    key: `test-${test.id}`, type: test.needsReschedule ? 'flagged' : 'test', label: 'Driving test',
    name: test.learnerName, detail: test.vehicleLabel ?? 'No vehicle assigned', phone: test.learnerPhone,
    startsAt: test.startsAt, endsAt: test.endsAt, vehicleId: test.vehicleId, test,
  }
}

export const byStart = (a: Entry, b: Entry) => Date.parse(a.startsAt) - Date.parse(b.startsAt)

export function entries(day: SchoolDay): Entry[] {
  // Cancelled lessons remain in the history but no longer occupy the grid.
  return [
    ...day.lessons.filter(l => l.status !== 'cancelled' && l.status !== 'cancelled_late').map(l => lessonEntry(l)),
    ...day.tests.map(testEntry),
    ...day.absences.map(({ id, instructorId, startsAt, endsAt, reason }): Entry => ({
      key: `absence-${id}`, type: 'block', label: 'Absence', instructorId, startsAt, endsAt,
      name: day.instructors.find(i => i.id === instructorId)?.fullName ?? `Instructor #${instructorId}`, detail: reason,
    })),
    ...day.unavailability.map(({ id, vehicleId, startsAt, endsAt, kind, note }): Entry => ({
      key: `vehicle-${id}`, type: 'block', label: kind === 'garage' ? 'Garage visit' : 'Breakdown', vehicleId, startsAt, endsAt,
      name: day.vehicles.find(v => v.id === vehicleId)?.label ?? `Vehicle #${vehicleId}`, detail: note,
    })),
  ].sort(byStart)
}

export function timeRange({ startsAt, endsAt }: Entry) {
  if (!endsAt) return `From ${formatDayTime(startsAt)} · ongoing`
  const end = puneDate(startsAt) === puneDate(endsAt) ? formatTime(endsAt) : formatDayTime(endsAt)
  return `${formatDayTime(startsAt)} – ${end}`
}

export const lessonStatus = { booked: 'Booked', completed: 'Completed', no_show: 'Did not come', cancelled: 'Cancelled', cancelled_late: 'Cancelled late' }
export const testStatus = { scheduled: 'Scheduled', passed: 'Passed', failed: 'Failed' }
