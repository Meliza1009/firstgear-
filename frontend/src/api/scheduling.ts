import { puneDate } from '../lib/format'
import type { Availability, Lesson, VehicleType } from '../types'
import { api, SampleError } from './client'
import { orSample, samplePause } from './sample'
import * as data from './sample-data'

const taken = new Set<string>()

function sampleSlots(date: string, minutes: number): string[] {
  const slots: string[] = []
  const now = Date.now()
  for (let m = 6 * 60; m + minutes <= 20 * 60; m += 15) {
    const iso = data.puneIso(date, m)
    const busy = (m / 15 + Number(date.slice(-2))) % 4 === 1 || taken.has(iso)
    if (!busy && Date.parse(iso) > now) slots.push(iso)
  }
  return slots
}

function sampleBook(startsAt: string, minutes: number, lesson: Omit<Lesson, 'id' | 'startsAt' | 'endsAt' | 'status' | 'needsReschedule' | 'instructorId' | 'instructorName' | 'vehicleId' | 'vehicleLabel'>, vehicleType: VehicleType): Lesson {
  const date = puneDate(startsAt)
  // The first request for a 7:00 AM slot loses the race, so the "slot has gone" path can be seen without a server.
  if (startsAt.includes('T07:00') && !taken.has(startsAt)) {
    taken.add(startsAt)
    throw new SampleError('SLOT_UNAVAILABLE', 'That time has just been taken.', { alternatives: sampleSlots(date, minutes).slice(0, 5) })
  }
  if (!sampleSlots(date, minutes).includes(startsAt)) {
    throw new SampleError('SLOT_UNAVAILABLE', 'That time has just been taken.', { alternatives: sampleSlots(date, minutes).slice(0, 5) })
  }
  taken.add(startsAt)
  const booked: Lesson = {
    ...lesson,
    id: data.newId(),
    status: 'booked',
    needsReschedule: false,
    instructorId: 1,
    instructorName: 'Demo Instructor',
    vehicleId: vehicleType === 'car' ? 3 : 14,
    vehicleLabel: vehicleType === 'car' ? 'Car 3' : 'Scooter 2',
    startsAt,
    endsAt: new Date(Date.parse(startsAt) + minutes * 60_000).toISOString(),
  }
  data.lessons.push(booked)
  return booked
}

export interface TrialQuery {
  vehicleType: VehicleType
  womanInstructor: boolean
  date: string
}

export function getTrialAvailability(query: TrialQuery): Promise<Availability> {
  return orSample(
    async () => (await api.get<Availability>('/availability', { params: query })).data,
    async () => {
      await samplePause()
      const minutes = query.vehicleType === 'car' ? 45 : 30
      return { date: query.date, minutes, slots: sampleSlots(query.date, minutes) }
    },
  )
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
      const enquiry = data.enquiries.find((e) => e.id === enquiryId)
      if (!enquiry) throw new SampleError('NOT_FOUND', 'That enquiry does not exist')
      const minutes = enquiry.vehicleType === 'car' ? 45 : 30
      const lesson = sampleBook(
        input.startsAt,
        minutes,
        { kind: 'trial', learnerId: enquiry.learner.id, learnerName: enquiry.learner.fullName, enrolmentId: null, pickup: input.pickup ?? false, pickupAddress: input.pickupAddress ?? '' },
        enquiry.vehicleType,
      )
      enquiry.status = 'trial_booked'
      return lesson
    },
  )
}
