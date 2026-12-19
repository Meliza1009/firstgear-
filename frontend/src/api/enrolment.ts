import { schoolNow } from '../lib/format'
import type { Course, Enquiry, User, VehicleType } from '../types'
import { registerDemoBill } from './billing'
import { api, SampleError } from './client'
import { orSample, samplePause } from './sample'
import { demoAccounts, demoEnrolments, demoPasswords, enquiries, learners, newId, SAMPLE_USERS } from './sample-data'

export interface EnrolmentRequest {
  courseId: number
  wantsPickup: boolean
  pickupAddress?: string
  wantsWomanInstructor: boolean
  learnerEmail: string
  dateOfBirth: string
  parent?: { fullName: string; email: string; phone?: string; paysForCourse: boolean }
  governmentFees: { description: string; amountPaise: number }[]
  lessonsPurchased?: number
  vehicleType?: VehicleType
}

interface Login {
  email: string
  temporaryPassword: string
}

export interface EnrolmentResult {
  enrolment: { id: number; learnerId: number; courseId: number; lessonsPurchased: number }
  invoice: { id: number; invoiceNo: string; totalPaise: number }
  learnerLogin: Login | null
  parentLogin?: Login
}

/** GET /enquiries supports an unfiltered list, including trials and already-enrolled records. */
export async function getEnquiryForEnrolment(id: number) {
  if (!Number.isSafeInteger(id) || id <= 0) throw new SampleError('NOT_FOUND', 'Invalid enquiry number.')
  const list = await orSample(async () => (await api.get<Enquiry[]>('/enquiries')).data, () => enquiries)
  const enquiry = list.find((entry) => entry.id === id)
  if (!enquiry) throw new SampleError('NOT_FOUND', 'This enquiry could not be found.')
  return enquiry
}

function demoLogin(role: 'learner' | 'parent', fullName: string, email: string, learnerId: number): Login {
  const user: User = { id: newId(), email, fullName, role, learnerId: role === 'learner' ? learnerId : null, instructorId: null }
  const temporaryPassword = Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => byte.toString(16).padStart(2, '0')).join('')
  demoAccounts.push({ user, password: temporaryPassword, linkedLearnerIds: [learnerId] })
  return { email, temporaryPassword }
}

async function enrolSample(learnerId: number, enquiryId: number | undefined, course: Course, input: EnrolmentRequest): Promise<EnrolmentResult> {
  await samplePause()
  const learner = learners.find((row) => row.id === learnerId)
  const enquiry = enquiries.find((row) => row.id === enquiryId)
  if (!learner || (enquiryId && !enquiry)) throw new SampleError('NOT_FOUND', 'Learner or enquiry unavailable.')
  if (enquiry?.status === 'enrolled' || enquiry?.status === 'closed') {
    throw new SampleError('ENQUIRY_UNAVAILABLE', 'This enquiry has already been enrolled or closed.')
  }

  const users = [...SAMPLE_USERS, ...demoAccounts.map((account) => account.user)]
  const existing = users.find((user) => user.learnerId === learnerId)
  const parent = users.find((user) => user.email === input.parent?.email)
  if (existing && existing.email !== input.learnerEmail) throw new SampleError('LEARNER_EMAIL', 'Use the learner’s current sign-in email.')
  if ((!existing && users.some((user) => user.email === input.learnerEmail)) || (parent && parent.role !== 'parent')) {
    throw new SampleError('EMAIL_IN_USE', 'That email is already in use.')
  }

  const enrolment = {
    id: newId(), learnerId, courseId: course.id, status: 'active' as const,
    vehicleType: input.vehicleType ?? course.vehicleType!,
    lessonsPurchased: input.lessonsPurchased ?? course.lessonsIncluded!,
    wantsPickup: input.wantsPickup, pickupAddress: input.pickupAddress ?? '',
    wantsWomanInstructor: input.wantsWomanInstructor, signedAt: null, createdAt: schoolNow().toISOString(),
  }
  const invoiceId = newId()
  const invoice = {
    id: invoiceId, invoiceNo: `INV-${String(invoiceId).padStart(6, '0')}`,
    totalPaise: course.pricePaise * (course.pricedPerLesson ? enrolment.lessonsPurchased : 1)
      + input.governmentFees.reduce((sum, fee) => sum + fee.amountPaise, 0),
  }

  learner.email = input.learnerEmail
  learner.dateOfBirth = input.dateOfBirth
  if (enquiry) enquiry.status = 'enrolled'
  demoEnrolments.push(enrolment)
  const learnerLogin = existing ? null : demoLogin('learner', learner.fullName, learner.email, learner.id)
  const parentLogin = input.parent && !parent ? demoLogin('parent', input.parent.fullName, input.parent.email, learner.id) : undefined
  if (input.parent) {
    // The built-in parent starts with paying access to learner 1, even before being linked to another learner.
    let account = demoAccounts.find((row) => row.user.email === input.parent?.email)
    if (!account && parent) {
      account = { user: parent, password: demoPasswords.get(parent.id) ?? 'sample', linkedLearnerIds: [1], payingLearnerIds: [1] }
      demoAccounts.push(account)
    }
    if (account) {
      if (!account.linkedLearnerIds.includes(learnerId)) account.linkedLearnerIds.push(learnerId)
      if (input.parent.paysForCourse) {
        account.payingLearnerIds ??= []
        if (!account.payingLearnerIds.includes(learnerId)) account.payingLearnerIds.push(learnerId)
      }
    }
  }
  registerDemoBill(invoice, learnerId, course.name, input.governmentFees, course.pricedPerLesson ? 'refresher' : 'course_fee', course.id)
  return { enrolment, invoice, learnerLogin, parentLogin }
}

export function enrol(learnerId: number, enquiryId: number | undefined, course: Course, input: EnrolmentRequest) {
  return orSample(
    async () => {
      const url = enquiryId ? `/enquiries/${enquiryId}/enrol` : `/learners/${learnerId}/enrolments`
      return (await api.post<EnrolmentResult>(url, input)).data
    },
    () => enrolSample(learnerId, enquiryId, course, input),
  )
}
