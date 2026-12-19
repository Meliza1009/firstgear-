import { addDays, puneDate } from '../lib/format'
import type { Course, Enquiry, LearnerSummary, Lesson, User } from '../types'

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

export const lessons: Lesson[] = []

let nextId = 100
export const newId = () => nextId++
