import { formatDayTime, schoolNow } from '../lib/format'
import type { Lesson, VehicleType } from '../types'
import { api, SampleError } from './client'
import { listVehicles } from './fleet'
import { listLessons } from './lessons'
import { addDemoNotice } from './notifications'
import { isDemoSession, orSample, samplePause } from './sample'
import { courses, demoAccounts, demoEnrolments, learners, lessons, SAMPLE_USERS } from './sample-data'
import { demoInstructors } from './shifts'

export interface Skill {
  id: number
  name: string
}

export interface Completion {
  actualMinutes: number
  note: string
  ratings: { skillId: number; rating: number }[]
}

export interface Session {
  kind: 'simulator' | 'theory' | 'road_signs'
  attendedOn: string
}

export async function getInstructorDay(instructorId: number | null | undefined, date: string) {
  if (!instructorId) throw new SampleError('INSTRUCTOR_REQUIRED', 'The office needs to link your instructor account.')
  const day = await listLessons({ instructorId, from: date, to: date })
  if (!isDemoSession()) return day
  return day.map(lesson => ({
    ...lesson,
    learnerPhone: lesson.learnerPhone ?? learners.find(row => row.id === lesson.learnerId)?.phone,
  }))
}

export async function getInstructorLesson(instructorId: number | null | undefined, id: number, date?: string): Promise<Lesson | null> {
  if (!instructorId || !Number.isSafeInteger(id) || id < 1) return null
  const rows = await listLessons({ instructorId, from: date, to: date })
  return rows.find(row => row.id === id && row.instructorId === instructorId) ?? null
}

export const sampleSkills: Record<VehicleType, Skill[]> = {
  car: [{ id: 1, name: 'Steering' }, { id: 2, name: 'Reverse parking' }, { id: 3, name: 'Hill start' }],
  scooter: [{ id: 4, name: 'Balance' }, { id: 5, name: 'Braking' }, { id: 6, name: 'Turning' }],
}

export async function getLessonSkills(lesson: Lesson): Promise<Skill[]> {
  const vehicleType = lesson.vehicleType ?? (await listVehicles()).find(row => row.id === lesson.vehicleId)?.vehicleType
  if (!vehicleType) throw new SampleError('VEHICLE_NOT_FOUND', 'Could not find this lesson’s vehicle.')
  return orSample(
    async () => (await api.get<Skill[]>('/skills', { params: { vehicleType } })).data,
    () => sampleSkills[vehicleType],
  )
}

function editableLesson(id: number): Lesson {
  const lesson = lessons.find(row => row.id === id)
  if (lesson?.status !== 'booked') throw new SampleError('LESSON_NOT_BOOKED', 'This lesson is no longer booked.')
  if (lesson.needsReschedule) throw new SampleError('LESSON_NEEDS_RESCHEDULE', 'The office needs to reschedule this lesson.')
  if (Date.parse(lesson.startsAt) > schoolNow().getTime()) throw new SampleError('LESSON_NOT_STARTED', 'This lesson has not started yet.')
  return lesson
}

export function markNoShow(id: number): Promise<void> {
  return orSample(
    async () => { await api.post(`/lessons/${id}/no-show`) },
    async () => {
      await samplePause()
      const lesson = editableLesson(id)
      Object.assign(lesson, { status: 'no_show', actualMinutes: 0, payRatePaise: 0 })
      const users = [...SAMPLE_USERS, ...demoAccounts.map(account => account.user)]
      const learner = users.find(user => user.learnerId === lesson.learnerId)
      if (learner) addDemoNotice(learner.id, {
        kind: 'lesson_no_show', title: 'Missed lesson', link: '/learner/lessons',
        body: `You were marked absent for your lesson on ${formatDayTime(lesson.startsAt)}.`,
      })
    },
  )
}

export function completeLesson(id: number, input: Completion): Promise<void> {
  return orSample(
    async () => { await api.post(`/lessons/${id}/complete`, input) },
    async () => {
      await samplePause()
      const lesson = editableLesson(id)
      const payRatePaise = demoInstructors.find(row => row.id === lesson.instructorId)?.hourlyRatePaise
      Object.assign(lesson, input, { status: 'completed', completedAt: schoolNow().toISOString(), payRatePaise })
    },
  )
}

const demoSessions: Array<Session & { enrolmentId: number }> = []

export function recordSession(enrolmentId: number, input: Session): Promise<void> {
  return orSample(
    async () => { await api.post(`/enrolments/${enrolmentId}/sessions`, input) },
    async () => {
      await samplePause()
      const enrolment = demoEnrolments.find(row => row.id === enrolmentId)
      const course = courses.find(row => row.id === enrolment?.courseId)
      const included = {
        simulator: course?.simulatorSessions,
        theory: course?.includesTheoryClasses,
        road_signs: course?.includesRoadSignsClass,
      }
      if (!course || !included[input.kind]) throw new SampleError('NOT_IN_COURSE', 'This session is not included in the course.')
      const used = demoSessions.filter(row => row.enrolmentId === enrolmentId && row.kind === 'simulator').length
      if (input.kind === 'simulator' && used >= course.simulatorSessions) {
        throw new SampleError('NO_SESSIONS_LEFT', 'All simulator sessions have already been recorded.')
      }
      demoSessions.push({ ...input, enrolmentId })
    },
  )
}
