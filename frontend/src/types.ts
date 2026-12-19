export type Role = 'owner' | 'office' | 'instructor' | 'learner' | 'parent'

export interface User {
  id: number
  email: string
  fullName: string
  role: Role
  isActive?: boolean
  learnerId: number | null
  instructorId: number | null
}

export interface ApiErrorBody {
  error: string
  code: string
  details?: unknown
}

export interface FieldIssue {
  path: string
  message: string
}

export type VehicleType = 'car' | 'scooter'

export interface Course {
  id: number
  code: string
  name: string
  vehicleType: VehicleType | null
  pricePaise: number
  pricedPerLesson: boolean
  lessonsIncluded: number | null
  lessonMinutes: number
  simulatorSessions: number
  includesPickup: boolean
  includesTheoryClasses: boolean
  includesRoadSignsClass: boolean
  includesLicenceHelp: boolean
  forLicenceHolders: boolean
}

export interface LearnerSummary {
  id: number
  learnerCode: string
  fullName: string
  phone: string
  email: string
  dateOfBirth: string | null
  address: string
}

export type EnquirySource = 'call' | 'walk_in' | 'whatsapp'
export type EnquiryStatus = 'open' | 'trial_booked' | 'enrolled' | 'closed'

export interface Enquiry {
  id: number
  source: EnquirySource
  status: EnquiryStatus
  vehicleType: VehicleType
  courseId: number | null
  hasLearnerLicence: boolean
  wantsTrial: boolean
  pickupAddress: string
  pickupTimeNote: string
  enquirerName: string
  enquirerPhone: string
  notes: string
  followUpOn: string | null
  createdAt: string
  learner: LearnerSummary
}

export interface NewLearner {
  fullName: string
  phone: string
  email?: string
  dateOfBirth?: string
  address?: string
}

export interface EnquiryInput {
  source: EnquirySource
  learnerId?: number
  learner?: NewLearner
  vehicleType: VehicleType
  courseId?: number
  hasLearnerLicence: boolean
  wantsTrial: boolean
  pickupAddress?: string
  pickupTimeNote?: string
  enquirerName?: string
  enquirerPhone?: string
  notes?: string
  followUpOn?: string
}

export type LessonKind = 'course' | 'extra' | 'trial'
export type LessonStatus = 'booked' | 'completed' | 'no_show' | 'cancelled' | 'cancelled_late'

export interface Lesson {
  id: number
  kind: LessonKind
  status: LessonStatus
  learnerId: number
  learnerName: string
  learnerPhone?: string
  vehicleType?: VehicleType
  enrolmentId: number | null
  instructorId: number
  instructorName: string
  vehicleId: number
  vehicleLabel: string
  startsAt: string
  endsAt: string
  pickup: boolean
  pickupAddress: string
  needsReschedule: boolean
}

export interface Availability {
  date: string
  minutes: number
  slots: string[]
}
