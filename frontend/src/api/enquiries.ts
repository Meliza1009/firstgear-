import { puneDate, schoolNow } from '../lib/format'
import type { Enquiry, EnquiryInput, EnquiryStatus, LearnerSummary } from '../types'
import { api, SampleError } from './client'
import { orSample, samplePause } from './sample'
import * as data from './sample-data'

/** Overdue follow-ups first, then by follow-up date, then oldest. The server sorts the same way. */
function sorted(list: Enquiry[]): Enquiry[] {
  const rank = (e: Enquiry) => e.followUpOn ?? '9999-12-31'
  return [...list].sort((a, b) => rank(a).localeCompare(rank(b)) || a.createdAt.localeCompare(b.createdAt))
}

export function listEnquiries(status: EnquiryStatus): Promise<Enquiry[]> {
  return orSample(
    async () => sorted((await api.get<Enquiry[]>('/enquiries', { params: { status } })).data),
    async () => {
      await samplePause()
      return sorted(data.enquiries.filter((e) => e.status === status))
    },
  )
}

export function createEnquiry(input: EnquiryInput): Promise<Enquiry> {
  return orSample(
    async () => (await api.post<Enquiry>('/enquiries', input)).data,
    async () => {
      await samplePause()
      let learner: LearnerSummary | undefined
      if (input.learnerId) {
        learner = data.learners.find((l) => l.id === input.learnerId)
        if (!learner) throw new SampleError('NOT_FOUND', 'That learner is not on file')
      } else if (input.learner) {
        const id = data.newId()
        learner = {
          id,
          learnerCode: `FG-${String(id).padStart(5, '0')}`,
          fullName: input.learner.fullName,
          phone: input.learner.phone,
          email: input.learner.email ?? '',
          dateOfBirth: input.learner.dateOfBirth ?? null,
          address: input.learner.address ?? '',
        }
        data.learners.push(learner)
      } else {
        throw new SampleError('VALIDATION', 'Add the person or pick one on file', [{ path: 'learner.fullName', message: 'Enter the name' }])
      }
      const created: Enquiry = {
        id: data.newId(),
        source: input.source,
        status: 'open',
        vehicleType: input.vehicleType,
        courseId: input.courseId ?? null,
        hasLearnerLicence: input.hasLearnerLicence,
        wantsTrial: input.wantsTrial,
        pickupAddress: input.pickupAddress ?? '',
        pickupTimeNote: input.pickupTimeNote ?? '',
        enquirerName: input.enquirerName ?? '',
        enquirerPhone: input.enquirerPhone ?? '',
        notes: input.notes ?? '',
        followUpOn: input.followUpOn ?? null,
        createdAt: schoolNow().toISOString(),
        learner,
      }
      data.enquiries.push(created)
      return created
    },
  )
}

export interface EnquiryPatch {
  followUpOn?: string | null
  notes?: string
  status?: 'closed'
}

export function updateEnquiry(id: number, patch: EnquiryPatch): Promise<Enquiry> {
  return orSample(
    async () => (await api.patch<Enquiry>(`/enquiries/${id}`, patch)).data,
    async () => {
      await samplePause()
      const found = data.enquiries.find((e) => e.id === id)
      if (!found) throw new SampleError('NOT_FOUND', 'That enquiry does not exist')
      if (found.status === 'enrolled') throw new SampleError('ENQUIRY_ALREADY_ENROLLED', 'This enquiry has already become an enrolment')
      Object.assign(found, patch)
      return found
    },
  )
}

export const isOverdue = (enquiry: Enquiry) => enquiry.followUpOn !== null && enquiry.followUpOn < puneDate()
