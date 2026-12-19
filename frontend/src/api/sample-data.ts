import { addDays, puneDate } from '../lib/format'
import type { Course, Enquiry, LearnerSummary, Lesson, User, VehicleType } from '../types'

// Everything here is invented. It stands in for server routes that are not merged yet.

export const SAMPLE_USERS: User[] = [
  { id: 1, email: 'owner@firstgear.demo', fullName: 'Vikram Joshi', role: 'owner', learnerId: null, instructorId: null },
  { id: 2, email: 'office@firstgear.demo', fullName: 'Sneha Kulkarni', role: 'office', learnerId: null, instructorId: null },
  { id: 3, email: 'instructor@firstgear.demo', fullName: 'Prakash Shinde', role: 'instructor', learnerId: null, instructorId: 1 },
  { id: 4, email: 'learner@firstgear.demo', fullName: 'Ananya Patil', role: 'learner', learnerId: 1, instructorId: null },
  { id: 5, email: 'parent@firstgear.demo', fullName: 'Suresh Patil', role: 'parent', learnerId: null, instructorId: null },
]

const today = puneDate()

/** 'YYYY-MM-DD' and minutes after midnight in Pune -> ISO string with the Pune offset. */
export function puneIso(date: string, minutes: number): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}:00+05:30`
}

export const courses: Course[] = [
  { id: 1, code: 'TWO_WHEELER', name: 'Two-Wheeler', vehicleType: 'scooter', pricePaise: 350000, pricedPerLesson: false, lessonsIncluded: 10, lessonMinutes: 30, simulatorSessions: 0, includesPickup: false, includesTheoryClasses: false, includesRoadSignsClass: true, includesLicenceHelp: false, forLicenceHolders: false },
  { id: 2, code: 'CAR_LEARNER', name: 'Car Learner', vehicleType: 'car', pricePaise: 750000, pricedPerLesson: false, lessonsIncluded: 20, lessonMinutes: 45, simulatorSessions: 4, includesPickup: true, includesTheoryClasses: true, includesRoadSignsClass: false, includesLicenceHelp: false, forLicenceHolders: false },
  { id: 3, code: 'CAR_LICENCE', name: 'Car + Licence', vehicleType: 'car', pricePaise: 1050000, pricedPerLesson: false, lessonsIncluded: 20, lessonMinutes: 45, simulatorSessions: 4, includesPickup: true, includesTheoryClasses: true, includesRoadSignsClass: false, includesLicenceHelp: true, forLicenceHolders: false },
  { id: 4, code: 'REFRESHER', name: 'Refresher', vehicleType: null, pricePaise: 70000, pricedPerLesson: true, lessonsIncluded: null, lessonMinutes: 60, simulatorSessions: 0, includesPickup: false, includesTheoryClasses: false, includesRoadSignsClass: false, includesLicenceHelp: false, forLicenceHolders: true },
]

export const settings: Record<string, unknown> = {
  opening_time: '06:00',
  closing_time: '20:00',
  late_cancel_hours: 3,
  extra_lesson_price_paise: 45000,
  slot_step_minutes: 15,
  pickup_gap_minutes: 15,
  morning_shift: { start: '06:00', end: '13:00' },
  evening_shift: { start: '13:00', end: '20:00' },
  gst_rate_bp: 1800,
  prices_include_gst: true,
  quiz_question_count: 10,
  quiz_ready_percent: 80,
  vehicle_reminder_days: 14,
  licence_reminder_days: 30,
  test_block_minutes: 120,
  week_starts_on: 'Monday',
}

const person = (id: number, fullName: string, phone: string, dateOfBirth: string | null = null, address = ''): LearnerSummary => ({
  id,
  learnerCode: `FG-${String(id).padStart(5, '0')}`,
  fullName,
  phone,
  email: '',
  dateOfBirth,
  address,
})

export const learners: LearnerSummary[] = [
  { ...person(1, 'Ananya Patil', '9000000001', '2004-03-14', 'Flat 12, Shanti Kunj, Kothrud, Pune'), email: 'learner@firstgear.demo' },
  person(2, 'Riya Joshi', '9000000002', '2006-07-02'),
  person(3, 'Arjun Mehta', '9000000003', '1996-11-20', 'B-404, Lotus Residency, Baner, Pune'),
  person(4, 'Kabir Deshmukh', '9000000004', '2008-12-01', '7 Sai Park, Aundh, Pune'),
  person(5, 'Meera Iyer', '9000000005'),
  person(6, 'Dev Deshmukh', '9000000004'),
  person(7, 'Kavya Nair', '9000000007', '1999-06-08'),
  person(8, 'Sameer Kadam', '9000000008', '2000-07-01'),
  person(9, 'Zoya Khan', '9000000009', '1998-05-18'),
  person(10, 'Nikhil Bhosale', '9000000010', '2002-02-20'),
]

const enquiry = (id: number, learnerId: number, rest: Partial<Enquiry>): Enquiry => ({
  id,
  source: 'call',
  status: 'open',
  vehicleType: 'car',
  courseId: null,
  hasLearnerLicence: false,
  wantsTrial: false,
  pickupAddress: '',
  pickupTimeNote: '',
  enquirerName: '',
  enquirerPhone: '',
  notes: '',
  followUpOn: null,
  createdAt: puneIso(addDays(today, -id), 10 * 60),
  learner: learners.find((l) => l.id === learnerId)!,
  ...rest,
})

export const enquiries: Enquiry[] = [
  enquiry(1, 2, { source: 'call', vehicleType: 'scooter', courseId: 1, notes: 'College student. Wants weekday mornings.', followUpOn: addDays(today, -2) }),
  enquiry(2, 3, { source: 'whatsapp', vehicleType: 'car', courseId: 2, wantsTrial: true, pickupAddress: 'B-404, Lotus Residency, Baner, Pune', pickupTimeNote: 'Before office, around 7 AM', notes: 'Nervous. Asked for a trial lesson first.', followUpOn: today }),
  enquiry(3, 4, { source: 'walk_in', vehicleType: 'car', courseId: 3, enquirerName: 'Rohan Deshmukh (father)', enquirerPhone: '9000000004', notes: 'Father enrolling his son, who has just turned 18.', followUpOn: addDays(today, 1) }),
  enquiry(4, 5, { source: 'call', vehicleType: 'car', courseId: 4, hasLearnerLicence: true, notes: 'Has a licence, wants confidence back.' }),
  enquiry(5, 6, { source: 'walk_in', status: 'trial_booked', vehicleType: 'car', courseId: 2, wantsTrial: true, notes: 'Trial went well.', followUpOn: addDays(today, 2) }),
]

// Changes made in a demo session live only in this tab until it is reloaded.
export const demoAccounts: { user: User; password: string; linkedLearnerIds: number[]; payingLearnerIds?: number[] }[] = []
export const demoPasswords = new Map<number, string>()

export interface DemoEnrolment {
  id: number
  learnerId: number
  courseId: number
  status: 'active' | 'completed'
  vehicleType: VehicleType
  lessonsPurchased: number
  wantsPickup: boolean
  pickupAddress: string
  wantsWomanInstructor: boolean
  signedAt: string | null
  createdAt: string
}

export const demoEnrolments: DemoEnrolment[] = [
  {
    id: 1, learnerId: 1, courseId: 3, status: 'active', vehicleType: 'car', lessonsPurchased: 20,
    wantsPickup: true, pickupAddress: learners[0].address, wantsWomanInstructor: false,
    signedAt: null, createdAt: puneIso(addDays(today, -12), 600),
  },
  ...[29, 162, 60, 2].map((days, index): DemoEnrolment => ({
    id: 7 + index, learnerId: 7 + index, courseId: index === 3 ? 1 : 3, status: 'active',
    vehicleType: index === 3 ? 'scooter' : 'car', lessonsPurchased: index === 3 ? 10 : 20,
    wantsPickup: false, pickupAddress: '', wantsWomanInstructor: false,
    signedAt: puneIso(addDays(today, -days), 615), createdAt: puneIso(addDays(today, -days), 600),
  })),
]

function lesson(id: number, day: number, minute: number): Lesson {
  const date = addDays(today, day)
  return {
    id, kind: 'course', status: day < 0 ? 'completed' : 'booked',
    learnerId: 1, learnerName: learners[0].fullName, enrolmentId: 1,
    instructorId: 1, instructorName: SAMPLE_USERS[2].fullName, vehicleId: 3, vehicleLabel: 'Car 3',
    startsAt: puneIso(date, minute), endsAt: puneIso(date, minute + 45),
    pickup: true, pickupAddress: learners[0].address, needsReschedule: false,
  }
}

function schoolLesson(id: number, learnerId: number, minute: number, instructorId: number, instructorName: string, car: number): Lesson {
  return {
    ...lesson(id, 0, minute), enrolmentId: learnerId, learnerId,
    learnerName: learners.find(l => l.id === learnerId)!.fullName, instructorId, instructorName,
    vehicleId: car, vehicleLabel: `Car ${car}`, pickup: false, pickupAddress: '',
  }
}

export const lessons: Lesson[] = [
  lesson(1, -1, 510), lesson(2, 0, 540), lesson(3, 1, 510),
  schoolLesson(4, 7, 615, 2, 'Priya Pawar', 5),
  schoolLesson(5, 8, 690, 3, 'Sanjay Gokhale', 7),
  schoolLesson(6, 9, 930, 8, 'Aditi Kulkarni', 2),
]

let nextId = 100
export const newId = () => nextId++
