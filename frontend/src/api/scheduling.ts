import { addDays, formatDayTime, puneDate, schoolNow } from '../lib/format'
import type { ApiErrorBody, Availability, Lesson, VehicleType } from '../types'
import { api, SampleError } from './client'
import { getDemoTests } from './licensing'
import { addDemoNotice } from './notifications'
import { orSample, samplePause } from './sample'
import { courses, demoAccounts, demoEnrolments, enquiries, lessons, newId, puneIso, SAMPLE_USERS, settings } from './sample-data'
import { demoFleet, demoVehicleBlocked } from './sample-fleet'
import { availableDemoInstructor, demoInstructors } from './shifts'

export interface TrialQuery {
  enquiryId: number
  vehicleType: VehicleType
  womanInstructor: boolean
  pickup: boolean
}

type SlotRequest = TrialQuery | { enrolmentId: number; pickup?: boolean } | { lessonId: number }

export function availabilityFor(date: string, request: SlotRequest): Promise<Availability> {
  return orSample(
    async () => (await api.get<Availability>('/availability', { params: { date, ...request } })).data,
    async () => {
      await samplePause()
      return demoSlots(date, requirements(request))
    },
  )
}

export interface SlotConflict {
  message: string
  alternatives: string[]
}

export function slotConflict(error: ApiErrorBody | null): SlotConflict | null {
  if (error?.code !== 'SLOT_UNAVAILABLE' && error?.code !== 'LEARNER_BUSY') return null
  const times = (error.details as { alternatives?: unknown } | undefined)?.alternatives
  return {
    message: error.error,
    alternatives: Array.isArray(times) ? times.filter(time => typeof time === 'string' && Number.isFinite(Date.parse(time))) : [],
  }
}

export interface TrialInput {
  startsAt: string
  womanInstructor?: boolean
  pickup?: boolean
  pickupAddress?: string
}

export function bookTrial(enquiryId: number, input: TrialInput): Promise<Lesson> {
  return orSample(
    async () => (await api.post<Lesson>(`/enquiries/${enquiryId}/trial`, input)).data,
    async () => {
      await samplePause()
      const enquiry = enquiries.find((row) => row.id === enquiryId)
      if (!enquiry || enquiry.status !== 'open') throw new SampleError('ENQUIRY_NOT_OPEN', 'This enquiry is no longer open.')
      const timing = reserveDemoTime(input.startsAt, {
        enquiryId, vehicleType: enquiry.vehicleType, pickup: !!input.pickup, womanInstructor: !!input.womanInstructor,
      })
      const lesson: Lesson = {
        ...timing, id: newId(), kind: 'trial', status: 'booked', needsReschedule: false,
        learnerId: enquiry.learner.id, learnerName: enquiry.learner.fullName, enrolmentId: null,
        pickup: !!input.pickup, pickupAddress: input.pickup ? input.pickupAddress ?? enquiry.pickupAddress : '',
      }
      lessons.push(lesson)
      demoNotice(lesson, 'booked')
      enquiry.status = 'trial_booked'
      return lesson
    },
  )
}

// The demo calendar and learner account use the same bookings and instructor/vehicle blocks.
function requirements(request: SlotRequest) {
  const moving = 'lessonId' in request ? lessons.find(row => row.id === request.lessonId) : undefined
  const trial = 'enquiryId' in request ? request : undefined
  const enrolmentId = 'enrolmentId' in request ? request.enrolmentId : moving?.enrolmentId
  const enrolled = demoEnrolments.find(row => row.id === enrolmentId)
  const course = courses.find(row => row.id === enrolled?.courseId)
  const vehicleType = enrolled?.vehicleType ?? trial?.vehicleType ?? demoFleet.find(row => row.id === moving?.vehicleId)?.vehicleType
  return {
    movingId: moving?.id,
    learnerId: moving?.learnerId ?? enrolled?.learnerId ?? enquiries.find(row => row.id === trial?.enquiryId)?.learner.id,
    vehicleType,
    minutes: moving ? (Date.parse(moving.endsAt) - Date.parse(moving.startsAt)) / 60_000 : course?.lessonMinutes ?? (vehicleType === 'scooter' ? 30 : 45),
    woman: enrolled?.wantsWomanInstructor ?? trial?.womanInstructor ?? demoInstructors.find(row => row.id === moving?.instructorId)?.isWoman ?? false,
    pickup: 'lessonId' in request ? !!moving?.pickup : request.pickup ?? enrolled?.wantsPickup ?? false,
  }
}

type Requirements = ReturnType<typeof requirements>

function demoAssignment(startsAt: string, request: Requirements) {
  const start = Date.parse(startsAt)
  const end = start + request.minutes * 60_000
  const endsAt = new Date(end).toISOString()
  const gap = Number(settings.pickup_gap_minutes) * 60_000
  const travel = request.pickup ? gap : 0
  const period = { startsAt: new Date(start - travel).toISOString(), endsAt: new Date(end + travel).toISOString() }
  const reserved = new Set<number | null>()
  for (const row of [...lessons.filter(l => l.id !== request.movingId && l.status === 'booked'), ...getDemoTests().filter(t => t.outcome === 'scheduled')]) {
    const existingStart = Date.parse(row.startsAt)
    const existingEnd = Date.parse(row.endsAt)
    if (row.learnerId === request.learnerId && start < existingEnd && end > existingStart) return null
    const buffer = travel + ('pickup' in row && row.pickup ? gap : 0)
    if (start < existingEnd + buffer && end > existingStart - buffer) reserved.add(row.vehicleId)
  }
  const instructor = availableDemoInstructor(startsAt, endsAt, request.woman, request.movingId, request.pickup)
  const vehicle = demoFleet.find(row => row.vehicleType === request.vehicleType && !reserved.has(row.id) && !demoVehicleBlocked(row.id, period))
  if (!instructor || !vehicle) return null
  return { startsAt, endsAt, instructorId: instructor.id, instructorName: instructor.fullName, vehicleId: vehicle.id, vehicleLabel: vehicle.label }
}

const taken = new Set<string>()

function demoSlots(date: string, request: Requirements): Availability {
  const slots: string[] = []
  const now = schoolNow().getTime()
  const clockMinutes = (value: unknown) => {
    const [hours, mins] = String(value).split(':').map(Number)
    return hours * 60 + mins
  }
  const close = clockMinutes(settings.closing_time)
  const step = Math.max(1, Number(settings.slot_step_minutes))
  for (let m = clockMinutes(settings.opening_time); m + request.minutes <= close; m += step) {
    const iso = puneIso(date, m)
    if (Date.parse(iso) > now && !taken.has(iso) && demoAssignment(iso, request)) slots.push(iso)
  }
  return { date, minutes: request.minutes, slots }
}

/** The first 7 AM request for a given day simulates another learner taking the last place. */
export function reserveDemoTime(startsAt: string, input: SlotRequest) {
  const date = puneDate(startsAt)
  const request = requirements(input)
  if (startsAt.includes('T07:00')) taken.add(startsAt)
  const { slots } = demoSlots(date, request)
  const assignment = demoAssignment(startsAt, request)
  if (!assignment || !slots.includes(startsAt)) {
    const alternatives = slots.filter((iso) => Date.parse(iso) > Date.parse(startsAt))
    if (alternatives.length < 5) alternatives.push(...demoSlots(addDays(date, 1), request).slots)
    throw new SampleError('SLOT_UNAVAILABLE', 'That time has just been taken.', { alternatives: alternatives.slice(0, 5) })
  }
  return assignment
}

export function demoNotice(lesson: Lesson, action: 'booked' | 'moved' | 'cancelled', previousInstructor?: number) {
  for (const user of [...SAMPLE_USERS, ...demoAccounts.map(account => account.user)]) {
    const learner = user.learnerId === lesson.learnerId
    if (!learner && user.instructorId !== lesson.instructorId && user.instructorId !== previousInstructor) continue
    addDemoNotice(user.id, {
      title: `Lesson ${action}`, kind: `lesson_${action}`, body: `${formatDayTime(lesson.startsAt)} · ${lesson.vehicleLabel}`,
      link: learner ? '/learner/lessons' : '/instructor',
    })
  }
}
