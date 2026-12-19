import { puneDate, schoolNow } from '../lib/format'
import type { Lesson } from '../types'
import { registerDemoBill } from './billing'
import { api, SampleError } from './client'
import { sampleCounts } from './learners'
import { orSample, samplePause } from './sample'
import { demoEnrolments, learners, lessons, newId, settings } from './sample-data'
import { demoNotice, reserveDemoTime } from './scheduling'

interface Filter {
  learnerId?: number
  instructorId?: number
  from?: string
  to?: string
}

export function listLessons(filter: Filter): Promise<Lesson[]> {
  return orSample(
    async () => (await api.get<Lesson[]>('/lessons', { params: filter })).data,
    () => lessons.filter((lesson) =>
      (!filter.learnerId || lesson.learnerId === filter.learnerId) &&
      (!filter.instructorId || lesson.instructorId === filter.instructorId) &&
      (!filter.from || puneDate(lesson.startsAt) >= filter.from) &&
      (!filter.to || puneDate(lesson.startsAt) <= filter.to)
    ).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)),
  )
}

export function lateCancellation(lesson: Lesson, hours: number) {
  return !lesson.needsReschedule && Date.parse(lesson.startsAt) - schoolNow().getTime() < hours * 3_600_000
}

interface Booking {
  enrolmentId: number
  startsAt: string
  pickup?: boolean
  confirmExtra?: boolean
}

export function bookLesson(input: Booking): Promise<Lesson> {
  return orSample(
    async () => (await api.post<Lesson>('/lessons', input)).data,
    async () => {
      await samplePause()
      const enrolment = demoEnrolments.find((row) => row.id === input.enrolmentId)
      const learner = learners.find((row) => row.id === enrolment?.learnerId)
      if (!enrolment || !learner) throw new SampleError('NOT_FOUND', 'This course was not found.')
      const extra = sampleCounts(enrolment).bookable <= 0
      if (extra && !input.confirmExtra) {
        throw new SampleError('EXTRA_LESSON_NEEDS_CONFIRMATION', 'Confirm the price before booking.', { pricePaise: settings.extra_lesson_price_paise })
      }
      const timing = reserveDemoTime(input.startsAt, input)
      const pickup = input.pickup ?? enrolment.wantsPickup
      const booked: Lesson = {
        id: newId(), enrolmentId: enrolment.id, kind: extra ? 'extra' : 'course', status: 'booked',
        learnerId: learner.id, learnerName: learner.fullName, ...timing,
        pickup, pickupAddress: pickup ? enrolment.pickupAddress : '', needsReschedule: false,
      }
      if (extra) {
        const id = newId()
        const totalPaise = Number(settings.extra_lesson_price_paise)
        registerDemoBill({ id, invoiceNo: `FG-${id}`, totalPaise }, learner.id, 'Extra lesson', [], 'extra_lesson', enrolment.courseId)
        enrolment.lessonsPurchased++
      }
      lessons.push(booked)
      demoNotice(booked, 'booked')
      return booked
    },
  )
}

function demoBooking(id: number) {
  const booked = lessons.find((row) => row.id === id && row.status === 'booked')
  if (!booked) throw new SampleError('LESSON_NOT_BOOKED', 'This lesson is no longer booked.')
  return booked
}

export function moveLesson(id: number, startsAt: string, learner: boolean): Promise<Lesson> {
  return orSample(
    async () => (await api.post<Lesson>(`/lessons/${id}/move`, { startsAt })).data,
    async () => {
      await samplePause()
      const booked = demoBooking(id)
      if (learner && lateCancellation(booked, Number(settings.late_cancel_hours))) {
        throw new SampleError('TOO_LATE_TO_MOVE', 'It is too late to move this lesson.')
      }
      const timing = reserveDemoTime(startsAt, { lessonId: id })
      const previous = booked.instructorId
      Object.assign(booked, { ...timing, needsReschedule: false })
      demoNotice(booked, 'moved', previous)
      return booked
    },
  )
}

interface Cancellation {
  status: 'cancelled_late' | 'cancelled'
  counted: boolean
}

export function cancelLesson(id: number, learner: boolean): Promise<Cancellation> {
  return orSample(
    async () => (await api.post<Cancellation>(`/lessons/${id}/cancel`)).data,
    async () => {
      await samplePause()
      const booked = demoBooking(id)
      const counted = learner && lateCancellation(booked, Number(settings.late_cancel_hours))
      booked.status = counted ? 'cancelled_late' : 'cancelled'
      booked.needsReschedule = false
      demoNotice(booked, 'cancelled')
      return { status: booked.status, counted }
    },
  )
}
