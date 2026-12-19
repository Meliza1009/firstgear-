import type { LearnerSummary, VehicleType } from '../types'
import { getInvoice, listInvoices } from './billing'
import { api, SampleError } from './client'
import { orSample, samplePause } from './sample'
import * as data from './sample-data'

export interface LearnerCourse {
  enrolmentId: number
  courseId: number
  name: string
  vehicleType: VehicleType
  status: 'active' | 'completed'
  counts: { entitled: number; counted: number; left: number; bookable: number }
}

export interface LearnerProfile extends LearnerSummary {
  userId?: number | null
  parents?: { userId: number; fullName: string; email: string; paysForCourse: boolean }[]
  courses: LearnerCourse[]
  balancePaise: number
}

export interface HistoryEvent {
  at: string
  type: string
  text: string
}

/** Matches name, phone or learner code. The server needs at least 2 characters. */
export function searchLearners(q: string): Promise<LearnerSummary[]> {
  return orSample(
    async () => (await api.get<LearnerSummary[]>('/learners', { params: { q } })).data,
    async () => {
      await samplePause(150)
      const needle = q.trim().toLowerCase()
      const digits = /^[+0-9 ]+$/.test(needle) ? needle.replace(/\D/g, '') : ''
      return data.learners
        .filter(person =>
          [person.fullName, person.phone, person.learnerCode].some(value => value.toLowerCase().includes(needle)) ||
          (digits && person.phone.replace(/\D/g, '').includes(digits))
        )
        .sort((a, b) => a.fullName.localeCompare(b.fullName))
        .slice(0, 20)
    },
  )
}

/** Booked lessons reserve a place but do not count as used yet. */
export function sampleCounts(enrolment: data.DemoEnrolment): LearnerCourse['counts'] {
  const lessons = data.lessons.filter(lesson => lesson.enrolmentId === enrolment.id)
  const entitled = enrolment.lessonsPurchased
  const counted = lessons.filter(lesson => ['completed', 'no_show', 'cancelled_late'].includes(lesson.status)).length
  const left = entitled - counted
  return { entitled, counted, left, bookable: left - lessons.filter(lesson => lesson.status === 'booked').length }
}

function samplePerson(id: number) {
  const learner = data.learners.find(row => row.id === id)
  if (!learner) throw new SampleError('NOT_FOUND', 'Learner not found.')
  const users = [...data.SAMPLE_USERS, ...data.demoAccounts.map(account => account.user)]
  return { learner, user: users.find(row => row.learnerId === id), users }
}

const courseName = (id: number) => data.courses.find(course => course.id === id)?.name ?? 'Course'

export function getLearner(id: number): Promise<LearnerProfile> {
  return orSample(
    async () => (await api.get<LearnerProfile>(`/learners/${id}`)).data,
    async () => {
      const { learner, user } = samplePerson(id)
      const courses = data.demoEnrolments.filter(e => e.learnerId === id).reverse().map(e => ({
        enrolmentId: e.id, courseId: e.courseId, name: courseName(e.courseId),
        vehicleType: e.vehicleType, status: e.status, counts: sampleCounts(e),
      }))
      const bills = await listInvoices(id)
      const balancePaise = bills.reduce((sum, bill) => sum + bill.balancePaise, 0)
      const parents = data.demoAccounts
        .filter(account => account.user.role === 'parent' && account.linkedLearnerIds.includes(id))
        .map(({ user: parent, payingLearnerIds }) => ({
          userId: parent.id, fullName: parent.fullName, email: parent.email, paysForCourse: payingLearnerIds?.includes(id) ?? false,
        }))
      const seeded = data.SAMPLE_USERS.find(row => row.role === 'parent')
      if (id === 1 && seeded && !parents.some(parent => parent.userId === seeded.id)) {
        parents.push({ userId: seeded.id, fullName: seeded.fullName, email: seeded.email, paysForCourse: true })
      }
      return { ...learner, userId: user?.id ?? null, courses, balancePaise, parents }
    },
  )
}

export function learnerHistory(id: number): Promise<HistoryEvent[]> {
  return orSample(
    async () => (await api.get<HistoryEvent[]>(`/learners/${id}/history`)).data,
    async () => {
      const events: HistoryEvent[] = []
      for (const row of data.enquiries.filter(row => row.learner.id === id)) {
        events.push({ at: row.createdAt, type: 'Enquiry', text: `Enquiry about ${row.vehicleType} lessons · ${row.status.replaceAll('_', ' ')}` })
      }
      for (const row of data.demoEnrolments.filter(row => row.learnerId === id)) {
        events.push({ at: row.createdAt, type: 'Enrolment', text: `Enrolled in ${courseName(row.courseId)}` })
        if (row.signedAt) events.push({ at: row.signedAt, type: 'Signature', text: `Signed the ${courseName(row.courseId)} form` })
      }
      for (const row of data.lessons.filter(row => row.learnerId === id)) {
        events.push({ at: row.startsAt, type: row.kind === 'trial' ? 'Trial' : 'Lesson', text: `${row.instructorName} · ${row.vehicleLabel} · ${row.status.replaceAll('_', ' ')}` })
      }
      for (const bill of await listInvoices(id)) {
        events.push({ at: data.puneIso(bill.issuedOn, 0), type: 'Invoice', text: `Issued ${bill.invoiceNo}` })
        for (const payment of (await getInvoice(bill.id)).payments) {
          events.push({ at: payment.receivedAt, type: 'Payment', text: `${payment.receiptNo} · ${payment.method.toUpperCase()} payment for ${bill.invoiceNo}` })
        }
      }
      return events.sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    },
  )
}

export type ContactChanges = Partial<Omit<LearnerSummary, 'id' | 'learnerCode'>>

export function editLearner(id: number, changes: ContactChanges): Promise<LearnerSummary> {
  return orSample(
    async () => (await api.patch<LearnerSummary>(`/learners/${id}`, changes)).data,
    () => {
      const { learner, user, users } = samplePerson(id)
      if (changes.email && user && users.some(other => other.id !== user.id && other.email === changes.email)) {
        throw new SampleError('EMAIL_IN_USE', 'That email is already in use.')
      }
      Object.assign(learner, changes)
      if (user) {
        user.fullName = learner.fullName
        user.email = learner.email
      }
      return learner
    },
  )
}

export function issueTemporaryPassword(userId: number) {
  return orSample(
    async () => (await api.post<{ temporaryPassword: string }>(`/users/${userId}/temporary-password`)).data,
    async () => {
      await samplePause()
      const account = data.demoAccounts.find(row => row.user.id === userId)
      const user = account?.user ?? data.SAMPLE_USERS.find(row => row.id === userId)
      if (user?.role !== 'learner' && user?.role !== 'parent') throw new SampleError('NOT_FOUND', 'No sign-in account found.')
      const temporaryPassword = Array.from(crypto.getRandomValues(new Uint8Array(8)), n => n.toString(16).padStart(2, '0')).join('')
      if (account) account.password = temporaryPassword
      else data.demoPasswords.set(userId, temporaryPassword)
      return { temporaryPassword }
    },
  )
}
