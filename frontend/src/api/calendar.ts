import type { Lesson } from '../types'
import { addDays } from '../lib/format'
import { api } from './client'
import { listVehicles } from './fleet'
import { getDemoTests } from './licensing'
import { getSettings } from './lookups'
import { orSample } from './sample'
import { learners, lessons } from './sample-data'
import { demoFleet } from './sample-fleet'
import { demoAbsences, listInstructors, shiftHours } from './shifts'

interface Interval {
  id: number
  startsAt: string
  endsAt: string | null
}

export interface CalendarTest extends Interval {
  endsAt: string
  learnerId: number
  learnerName: string
  learnerPhone: string
  vehicleId: number | null
  vehicleLabel: string | null
  outcome: 'scheduled' | 'passed' | 'failed'
  needsReschedule: boolean
}

export interface CalendarDay {
  lessons: Lesson[]
  tests: CalendarTest[]
  absences: (Interval & { instructorId: number; reason: string })[]
  unavailability: (Interval & { vehicleId: number; kind: 'garage' | 'breakdown'; note: string })[]
}

interface RescheduleQueue {
  lessons: (Lesson & { learnerPhone: string })[]
  tests: CalendarTest[]
}

const phone = (id: number) => learners.find(learner => learner.id === id)?.phone ?? ''

function demoTests(): CalendarTest[] {
  return getDemoTests().map(test => ({
    ...test,
    learnerPhone: phone(test.learnerId),
    vehicleLabel: demoFleet.find(v => v.id === test.vehicleId)?.label ?? null,
  }))
}

function demoDay(date: string): CalendarDay {
  const from = Date.parse(`${date}T00:00:00+05:30`)
  const until = Date.parse(`${addDays(date, 1)}T00:00:00+05:30`)
  const intersects = (row: Interval) => Date.parse(row.startsAt) < until && (!row.endsAt || Date.parse(row.endsAt) > from)
  return {
    lessons: lessons.filter(intersects),
    tests: demoTests().filter(intersects),
    absences: demoAbsences.filter(intersects),
    unavailability: demoFleet.flatMap(v => v.breakdowns.filter(intersects).map(block => ({ ...block, vehicleId: v.id }))),
  }
}

export function getCalendar(date: string) {
  return orSample(
    async () => (await api.get<CalendarDay>('/calendar', { params: { date } })).data,
    () => demoDay(date),
  )
}

export function getRescheduleQueue() {
  return orSample<RescheduleQueue>(
    async () => (await api.get<RescheduleQueue>('/reschedule-queue')).data,
    () => ({
      lessons: lessons.filter(l => l.status === 'booked' && l.needsReschedule).map(l => ({ ...l, learnerPhone: phone(l.learnerId) })),
      tests: demoTests().filter(t => t.outcome === 'scheduled' && t.needsReschedule),
    }),
  )
}

export async function getSchoolDay(date: string) {
  const [day, instructors, vehicles, settings] = await Promise.all([getCalendar(date), listInstructors(), listVehicles(), getSettings()])
  return { date, ...day, instructors, vehicles, shifts: shiftHours(settings) }
}

export type SchoolDay = Awaited<ReturnType<typeof getSchoolDay>>
