import { formatDayTime, puneDate, schoolNow } from '../lib/format'
import { api, SampleError } from './client'
import type { Recovery } from './fleet'
import { orSample, samplePause } from './sample'
import { demoAccounts, demoEnrolments, learners, lessons, newId, SAMPLE_USERS, settings } from './sample-data'
import { demoVehicleBlocked } from './sample-fleet'
import { addDemoNotice } from './notifications'

export interface InstructorInput {
  fullName: string
  email?: string
  phone?: string
  isWoman: boolean
  worksMorning: boolean
  worksEvening: boolean
  hourlyRatePaise: number
  isActive?: boolean
}

export interface Instructor extends Omit<InstructorInput, 'hourlyRatePaise'> {
  id: number
  absentNow: boolean
  hourlyRatePaise?: number
}

type Period = { startsAt: string; endsAt: string }
type AbsenceInput = Period & { reason: string }
export type Absence = AbsenceInput & { id: number; instructorId: number }
export type AbsenceReport = Recovery & { absence: Absence }
export type Shift = { start: string; end: string }

export function shiftHours(config: Record<string, unknown>) {
  return {
    morning: (config.morning_shift as Shift | undefined) ?? { start: '06:00', end: '13:00' },
    evening: (config.evening_shift as Shift | undefined) ?? { start: '13:00', end: '20:00' },
  }
}

export const demoAbsences: Absence[] = []
export const demoInstructors = [
  'Prakash Shinde', 'Priya Pawar', 'Sanjay Gokhale', 'Nitin Nair', 'Leena Joshi',
  'Rohan Jadhav', 'Amit Shah', 'Aditi Kulkarni', 'Kiran Rao', 'Vivek Kumar',
].map((fullName, index) => ({
  id: index + 1, fullName, isWoman: [1, 4, 7].includes(index), worksMorning: index < 6,
  worksEvening: index >= 5, hourlyRatePaise: 30000, isActive: true, absentNow: false,
  email: index ? `instructor${index + 1}@firstgear.demo` : SAMPLE_USERS[2].email, phone: '',
}))

function overlaps(a: Period, b: Period, gapMs = 0) {
  return Date.parse(a.endsAt) + gapMs > Date.parse(b.startsAt) && Date.parse(a.startsAt) - gapMs < Date.parse(b.endsAt)
}

export function availableDemoInstructor(startsAt: string, endsAt: string, woman = false, exceptLesson?: number, pickup = false) {
  const { morning, evening } = shiftHours(settings)
  const date = puneDate(startsAt)
  const inside = (shift: Shift) => Date.parse(startsAt) >= Date.parse(`${date}T${shift.start}:00+05:30`)
    && Date.parse(endsAt) <= Date.parse(`${date}T${shift.end}:00+05:30`)
  // Only instructor reservations need the pick-up gap. Shift and absence checks use teaching time.
  const padding = Number(settings.pickup_gap_minutes) * 60_000
  const period = { startsAt, endsAt }
  return demoInstructors.find(i => i.isActive && (!woman || i.isWoman)
    && ((i.worksMorning && i.worksEvening) || (i.worksMorning && inside(morning)) || (i.worksEvening && inside(evening)))
    && !demoAbsences.some(a => a.instructorId === i.id && overlaps(period, a))
    && !lessons.some(l => l.id !== exceptLesson && l.instructorId === i.id && l.status === 'booked'
      && overlaps(period, l, padding * (Number(pickup) + Number(l.pickup)))))
}

export function listInstructors(owner = false): Promise<Instructor[]> {
  return orSample(
    async () => (await api.get<Instructor[]>('/instructors')).data.filter(i => owner || i.isActive !== false),
    () => {
      const now = schoolNow().getTime()
      return demoInstructors.filter(i => owner || i.isActive).map(i => {
        const absentNow = demoAbsences.some(a => a.instructorId === i.id && Date.parse(a.startsAt) <= now && now < Date.parse(a.endsAt))
        const { id, fullName, isWoman, worksMorning, worksEvening } = i
        return owner ? { ...i, absentNow } : { id, fullName, isWoman, worksMorning, worksEvening, absentNow }
      })
    },
  )
}

export function saveInstructor(input: InstructorInput, id?: number): Promise<{ temporaryPassword?: string }> {
  return orSample(
    async () => {
      if (id) {
        await api.patch(`/instructors/${id}`, input)
        return {}
      }
      return (await api.post<{ temporaryPassword: string }>('/instructors', input)).data
    },
    async () => {
      await samplePause()
      const users = [...SAMPLE_USERS, ...demoAccounts.map(a => a.user)]
      if (input.email && (users.some(u => u.email === input.email && u.instructorId !== id)
        || demoInstructors.some(i => i.email === input.email && i.id !== id))) {
        throw new SampleError('EMAIL_IN_USE', 'This email is already in use.')
      }
      if (id) {
        const instructor = demoInstructors.find(i => i.id === id)
        if (!instructor) throw new SampleError('NOT_FOUND', 'Instructor not found.')
        if (input.isActive === false && lessons.some(l => l.instructorId === id && l.status === 'booked')) {
          throw new SampleError('ACTIVE_BOOKINGS', 'Move or cancel the instructor’s booked lessons first.')
        }
        Object.assign(instructor, input)
        const user = users.find(u => u.instructorId === id)
        if (user) Object.assign(user, { email: instructor.email, fullName: input.fullName, isActive: instructor.isActive })
        for (const lesson of lessons) if (lesson.instructorId === id) lesson.instructorName = input.fullName
        return {}
      }
      const instructorId = newId()
      const email = input.email!
      const temporaryPassword = Array.from(crypto.getRandomValues(new Uint8Array(8)), n => n.toString(16).padStart(2, '0')).join('')
      demoInstructors.push({ ...input, id: instructorId, email, phone: input.phone ?? '', isActive: true, absentNow: false })
      demoAccounts.push({
        user: { id: newId(), role: 'instructor', instructorId, learnerId: null, fullName: input.fullName, email },
        password: temporaryPassword, linkedLearnerIds: [],
      })
      return { temporaryPassword }
    },
  )
}

export function reportAbsence(instructorId: number, input: AbsenceInput): Promise<AbsenceReport> {
  return orSample(
    async () => (await api.post<AbsenceReport>(`/instructors/${instructorId}/absences`, input)).data,
    async () => {
      await samplePause()
      const absence = { ...input, id: newId(), instructorId }
      demoAbsences.push(absence)
      const moved: Recovery['moved'] = []
      const needsReschedule: Recovery['needsReschedule'] = []
      for (const lesson of lessons) {
        if (lesson.instructorId !== instructorId || lesson.status !== 'booked' || !overlaps(lesson, absence)) continue
        const { id: lessonId, startsAt, endsAt, learnerName, instructorName: from } = lesson
        const learnerPhone = learners.find(l => l.id === lesson.learnerId)?.phone ?? ''
        const contact = { lessonId, startsAt, learnerName, learnerPhone }
        const woman = demoEnrolments.find(e => e.id === lesson.enrolmentId)?.wantsWomanInstructor
          ?? demoInstructors.find(i => i.id === instructorId)?.isWoman
        const substitute = availableDemoInstructor(startsAt, endsAt, woman, lessonId, lesson.pickup)
        if (substitute) {
          lesson.instructorId = substitute.id
          lesson.instructorName = substitute.fullName
        }
        lesson.needsReschedule = !substitute || demoVehicleBlocked(lesson.vehicleId, lesson)
        if (substitute && !lesson.needsReschedule) moved.push({ ...contact, from, to: substitute.fullName })
        else needsReschedule.push({ ...contact, reason: substitute ? 'Vehicle unavailable' : 'No free instructor at that time' })
        for (const user of [...SAMPLE_USERS, ...demoAccounts.map(account => account.user)]) {
          const learner = user.learnerId === lesson.learnerId
          const staff = user.role === 'office' || user.role === 'owner'
          const instructor = user.instructorId === instructorId || user.instructorId === lesson.instructorId
          if (!learner && !(lesson.needsReschedule ? staff : instructor)) continue
          addDemoNotice(user.id, {
            kind: lesson.needsReschedule ? 'reschedule' : 'reassigned',
            title: lesson.needsReschedule ? 'Time change needed' : 'Instructor changed',
            body: lesson.needsReschedule
              ? `${learnerName} · ${formatDayTime(startsAt)} needs a new time.`
              : `${formatDayTime(startsAt)} · ${lesson.instructorName} will teach instead of ${from}.`,
            link: learner ? '/learner/lessons' : staff ? '/office' : '/instructor',
          })
        }
      }
      return { absence, moved, needsReschedule }
    },
  )
}

export function removeAbsence(instructorId: number, absenceId: number): Promise<void> {
  return orSample(
    async () => { await api.delete(`/instructors/${instructorId}/absences/${absenceId}`) },
    () => {
      const index = demoAbsences.findIndex(a => a.instructorId === instructorId && a.id === absenceId)
      if (index === -1) throw new SampleError('NOT_FOUND', 'This absence no longer exists.')
      demoAbsences.splice(index, 1)
      for (const lesson of lessons) {
        if (lesson.instructorId === instructorId && lesson.status === 'booked' && lesson.needsReschedule
          && !demoVehicleBlocked(lesson.vehicleId, lesson) && !demoAbsences.some(a => a.instructorId === instructorId && overlaps(lesson, a))) {
          lesson.needsReschedule = false
        }
      }
    },
  )
}
