import { addDays, formatDayTime, puneDate, schoolNow } from '../lib/format'
import type { Lesson } from '../types'
import { SampleError } from './client'
import { fileIssue } from './documents'
import type { Fine, FineInput, FineResult, Recovery, Vehicle, VehicleInput, VehicleDetail } from './fleet'
import { demoAccounts, demoEnrolments, learners, lessons, newId, puneIso, SAMPLE_USERS } from './sample-data'
import { addDemoNotice } from './notifications'

const today = puneDate()

// Mirror the IDs and labels in the school seed. Only the demo session reads this data.
export const demoFleet: VehicleDetail[] = Array.from({ length: 18 }, (_, i) => {
  const id = i + 1
  const car = id <= 12
  const number = car ? id : id - 12
  const expiresOn = addDays(today, 11 * id)
  const tomorrow = addDays(today, 1)
  return {
    id, isActive: true, lessonsAfterInsurance: 0, label: `${car ? 'Car' : 'Scooter'} ${number}`, vehicleType: car ? 'car' : 'scooter',
    plate: `DEMO-${car ? 'CAR' : 'SCOOTER'}-${String(number).padStart(2, '0')}`, status: 'available',
    nextServiceDueOn: addDays(today, 3 * id), nearestPaperExpiry: expiresOn, insuranceExpiresOn: expiresOn,
    papers: [{ id, title: 'Insurance', expiresOn, fileId: null, filename: null }],
    services: [], fuel: [], fines: [], totals: { servicePaise: 0, fuelPaise: 0, totalPaise: 0 },
    breakdowns: id === 12 ? [{
      id, kind: 'garage', startsAt: puneIso(tomorrow, 360), endsAt: puneIso(tomorrow, 780), note: 'Scheduled service',
    }] : [],
  }
})

addService(1, { serviceDate: today, description: 'Oil and filter change', costPaise: 184000 })
addService(14, { serviceDate: addDays(today, -2), description: 'Brake adjustment', costPaise: 35000 })
addFuel(3, { fuelDate: today, costPaise: 125000 })
addFuel(7, { fuelDate: addDays(today, -1), costPaise: 98000 })

export function demoVehicle(id: number) {
  const vehicle = demoFleet.find(v => v.id === id)
  if (!vehicle) throw new SampleError('NOT_FOUND', 'Vehicle not found.')
  const now = schoolNow().getTime()
  const active = vehicle.breakdowns.filter(b => Date.parse(b.startsAt) <= now && (!b.endsAt || Date.parse(b.endsAt) > now))
  vehicle.status = !vehicle.isActive ? 'inactive' : active.some(b => b.kind === 'breakdown') ? 'breakdown' : active.length ? 'garage' : 'available'
  vehicle.insuranceConflicts = lessons.filter(l => l.vehicleId === id && l.status === 'booked'
    && Date.parse(l.startsAt) >= now && vehicle.insuranceExpiresOn && puneDate(l.startsAt) > vehicle.insuranceExpiresOn)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .map(l => ({ ...contact(l), id: l.id }))
  vehicle.lessonsAfterInsurance = vehicle.insuranceConflicts.length
  return vehicle
}

export function summary(id: number): Vehicle {
  const { label, plate, vehicleType, status, isActive, nextServiceDueOn, nearestPaperExpiry, insuranceExpiresOn, lessonsAfterInsurance } = demoVehicle(id)
  return { id, label, plate, vehicleType, status, isActive, nextServiceDueOn, nearestPaperExpiry, insuranceExpiresOn, lessonsAfterInsurance }
}

export async function saveVehicle(input: VehicleInput, id?: number) {
  const { demoTests } = await import('./licensing')
  const plate = input.plate.trim().toUpperCase()
  const label = input.label.trim()
  if (demoFleet.some(v => v.id !== id && v.plate === plate)) throw new SampleError('PLATE_IN_USE', 'That registration is already on file.')
  if (demoFleet.some(v => v.id !== id && v.label === label)) throw new SampleError('LABEL_IN_USE', 'Another vehicle has this label.')
  if (!id) {
    id = newId()
    demoFleet.push({
      id, label, plate, vehicleType: input.vehicleType, isActive: input.isActive ?? true, status: 'available',
      insuranceExpiresOn: input.insuranceExpiresOn ?? null, nextServiceDueOn: input.nextServiceDueOn ?? null,
      nearestPaperExpiry: null, lessonsAfterInsurance: 0, papers: [], fuel: [], services: [], breakdowns: [], fines: [],
      totals: { servicePaise: 0, fuelPaise: 0, totalPaise: 0 },
    })
  } else {
    const vehicle = demoVehicle(id)
    const now = schoolNow().getTime()
    if ((vehicle.vehicleType !== input.vehicleType || (vehicle.isActive && input.isActive === false))
      && (lessons.some(l => l.vehicleId === id && l.status === 'booked' && Date.parse(l.endsAt) > now)
        || demoTests.some(t => t.vehicleId === id && t.outcome === 'scheduled' && Date.parse(t.endsAt) > now))) {
      throw new SampleError('VEHICLE_BOOKED', 'Move the remaining lessons or tests before changing the type or removing this vehicle from service.')
    }
    Object.assign(vehicle, { ...input, label, plate })
    for (const lesson of lessons) if (lesson.vehicleId === id) lesson.vehicleLabel = label
  }
  return summary(id)
}

export async function cancelGarage(blockId: number) {
  const vehicle = demoFleet.find(v => v.breakdowns.some(b => b.kind === 'garage' && b.id === blockId))
  const block = vehicle?.breakdowns.find(b => b.id === blockId)
  if (!vehicle || !block) throw new SampleError('NOT_FOUND', 'Garage visit not found.')
  if (Date.parse(block.startsAt) <= schoolNow().getTime()) throw new SampleError('ALREADY_STARTED', 'This garage visit has already begun.')
  vehicle.breakdowns.splice(vehicle.breakdowns.indexOf(block), 1)
  await clearFlags(vehicle.id)
}

export async function attachPaper(id: number, file: File) {
  const paper = demoFleet.flatMap(v => v.papers).find(p => p.id === id)
  if (!paper) throw new SampleError('NOT_FOUND', 'Paper not found.')
  const issue = await fileIssue(file)
  if (issue) throw new SampleError(file.size > 2 * 1024 * 1024 ? 'FILE_TOO_LARGE' : 'FILE_TYPE', issue)
  paper.filename = file.name
  paper.fileId ??= newId()
  return { id: paper.fileId, kind: 'vehicle_paper' as const, filename: file.name, sizeBytes: file.size }
}

type Period = { startsAt: string; endsAt: string | null }
function overlaps(a: Period, b: Period) {
  return (!a.endsAt || Date.parse(a.endsAt) > Date.parse(b.startsAt))
    && (!b.endsAt || Date.parse(b.endsAt) > Date.parse(a.startsAt))
}

export function demoVehicleBlocked(vehicleId: number, slot: Period) {
  const vehicle = demoFleet.find(v => v.id === vehicleId)
  return !vehicle?.isActive || (vehicle.insuranceExpiresOn != null && vehicle.insuranceExpiresOn < puneDate(slot.startsAt))
    || vehicle.breakdowns.some(b => overlaps(b, slot))
}

function contact(lesson: Lesson) {
  const { id, startsAt, learnerName, learnerId } = lesson
  const learnerPhone = learners.find(l => l.id === learnerId)?.phone ?? ''
  return { lessonId: id, startsAt, learnerName, learnerPhone }
}

// Keep references to the shared bookings so the calendar and lesson pages see each change.
async function bookings() {
  const { demoTests } = await import('./licensing')
  return [
    ...lessons.filter(l => l.status === 'booked'),
    ...demoTests.filter(t => t.outcome === 'scheduled'),
  ].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
}

type DemoBooking = Awaited<ReturnType<typeof bookings>>[number]

function bookingContact(row: DemoBooking) {
  if ('learnerId' in row) return { ...contact(row), learnerId: row.learnerId }
  const learnerId = demoEnrolments.find(e => e.id === row.enrolmentId)?.learnerId
  const learner = learners.find(l => l.id === learnerId)
  return {
    drivingTestId: row.id, startsAt: row.startsAt, learnerId,
    learnerName: learner?.fullName ?? '', learnerPhone: learner?.phone ?? '',
  }
}

export async function queue(id: number): Promise<Recovery['needsReschedule']> {
  return (await bookings()).filter(row => row.vehicleId === id && row.needsReschedule)
    .map(row => ({ ...bookingContact(row), reason: 'Choose a new time' }))
}

function notifyStaff(vehicleId: number, kind: string, title: string, body: string) {
  for (const user of SAMPLE_USERS) {
    if (user.role === 'office' || user.role === 'owner') {
      addDemoNotice(user.id, { kind, title, body, link: `/office/fleet/${vehicleId}` })
    }
  }
}

export async function blockVehicle(vehicleId: number, note = '', garage?: { startsAt: string; endsAt: string }) {
  const [rows, { demoAbsences }] = await Promise.all([bookings(), import('./shifts')])
  const vehicle = demoVehicle(vehicleId)
  if (!garage && vehicle.breakdowns.some(b => !b.endsAt)) throw new SampleError('ALREADY_UNAVAILABLE', 'This vehicle is already out of service.')
  if (garage && Date.parse(garage.startsAt) >= Date.parse(garage.endsAt)) throw new SampleError('VALIDATION', 'Choose a later end time.')
  const kind: 'garage' | 'breakdown' = garage ? 'garage' : 'breakdown'
  const unavailability = {
    id: newId(), vehicleId, note, kind,
    startsAt: garage?.startsAt ?? schoolNow().toISOString(), endsAt: garage?.endsAt ?? null,
  }
  vehicle.breakdowns.unshift(unavailability)
  if (!garage) notifyStaff(vehicleId, 'breakdown', 'Vehicle breakdown', `${vehicle.label} is out of service. ${note}`.trim())
  const moved: Recovery['moved'] = []
  const needsReschedule: Recovery['needsReschedule'] = []
  const users = [...SAMPLE_USERS, ...demoAccounts.map(account => account.user)]
  for (const row of rows) {
    if (row.vehicleId !== vehicleId || !overlaps(unavailability, row)) continue
    const contact = bookingContact(row)
    const spare = demoFleet.find(v => v.vehicleType === vehicle.vehicleType && v.id !== vehicleId
      && !demoVehicleBlocked(v.id, row) && !rows.some(r => r.vehicleId === v.id && overlaps(r, row)))
    if (spare) {
      row.vehicleId = spare.id
      if ('vehicleLabel' in row) row.vehicleLabel = spare.label
    }
    const when = formatDayTime(row.startsAt)
    row.needsReschedule = !spare || ('instructorId' in row && demoAbsences.some(a => a.instructorId === row.instructorId && overlaps(a, row)))
    if (!spare || row.needsReschedule) {
      const reason = spare ? 'Instructor unavailable' : `No free ${vehicle.vehicleType} at that time`
      needsReschedule.push({ ...contact, reason })
      notifyStaff(vehicleId, 'reschedule', 'Please contact the learner', `${contact.learnerName} · ${when}. ${reason}.`)
    } else {
      moved.push({ ...contact, from: vehicle.label, to: spare.label })
    }
    for (const user of users) {
      if (user.learnerId !== contact.learnerId && !('instructorId' in row && user.instructorId === row.instructorId)) continue
      addDemoNotice(user.id, {
        kind: row.needsReschedule ? 'reschedule' : 'reassigned',
        title: row.needsReschedule ? 'Time change needed' : 'Booking updated',
        body: row.needsReschedule ? `The booking on ${when} needs a new time.` : `${when} · ${vehicle.label} changed to ${spare?.label}.`,
        link: user.role === 'instructor' ? '/instructor' : 'instructorId' in row ? '/learner/lessons' : '/learner/licence',
      })
    }
  }
  if (!garage) vehicle.moved = moved
  return { unavailability, moved, needsReschedule }
}

async function clearFlags(vehicleId: number) {
  const [rows, { demoAbsences }] = await Promise.all([bookings(), import('./shifts')])
  const now = schoolNow().getTime()
  for (const row of rows) {
    if (row.vehicleId !== vehicleId || !row.needsReschedule || Date.parse(row.startsAt) < now) continue
    if (demoVehicleBlocked(vehicleId, row)) continue
    if ('instructorId' in row && demoAbsences.some(a => a.instructorId === row.instructorId && overlaps(a, row))) continue
    row.needsReschedule = false
  }
}

export async function restore(vehicleId: number) {
  const vehicle = demoVehicle(vehicleId)
  const block = vehicle.breakdowns.find(b => b.kind === 'breakdown' && !b.endsAt)
  if (!block) throw new SampleError('NOT_UNAVAILABLE', 'This vehicle has no open breakdown.')
  block.endsAt = schoolNow().toISOString()
  vehicle.moved = []
  await clearFlags(vehicleId)
  return { ...block, vehicleId }
}

export async function traceFine(input: FineInput): Promise<FineResult> {
  const { getDemoTests } = await import('./licensing')
  const vehicle = demoVehicle(input.vehicleId)
  const at = Date.parse(input.offenceAt)
  const covers = (slot: { startsAt: string; endsAt: string }) => Date.parse(slot.startsAt) <= at && at < Date.parse(slot.endsAt)
  const sameDay = lessons.filter(l => l.vehicleId === vehicle.id && ['booked', 'completed'].includes(l.status)
    && puneDate(l.startsAt) === puneDate(input.offenceAt))
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
    .map(l => ({ ...l, lessonId: l.id }))
  const match = sameDay.find(covers)
  const test = !match ? getDemoTests().find(t => t.vehicleId === vehicle.id && covers(t)) : undefined
  const before = match || test ? null : sameDay.findLast(l => Date.parse(l.endsAt) <= at) ?? null
  const after = match || test ? null : sameDay.find(l => Date.parse(l.startsAt) > at) ?? null
  const instructor = match ?? before ?? after
  const basis = match ? 'lesson' : test ? 'test' : instructor ? 'between_lessons' : undefined
  const trace = {
    lessonId: match?.id ?? null, drivingTestId: test?.id ?? null,
    instructorId: instructor?.instructorId ?? null, learnerId: match?.learnerId ?? test?.learnerId ?? null,
  }
  const fine: Fine = {
    id: newId(), ...input, ...trace, traceBasis: basis ?? null, tracedBy: basis ? 'system' : 'none',
    instructorName: instructor?.instructorName ?? null, learnerName: match?.learnerName ?? test?.learnerName ?? null,
  }
  vehicle.fines.unshift(fine)
  vehicle.fines.sort((a, b) => Date.parse(b.offenceAt) - Date.parse(a.offenceAt))
  return { fine, trace: { ...trace, basis, before, after } }
}

export async function assignFine(id: number, input: { instructorId?: number; learnerId?: number }) {
  const fine = demoFleet.flatMap(v => v.fines).find(f => f.id === id)
  if (!fine) throw new SampleError('NOT_FOUND', 'Fine not found.')
  const { demoInstructors } = await import('./shifts')
  const instructor = demoInstructors.find(u => u.id === input.instructorId)
  const learner = learners.find(l => l.id === input.learnerId)
  if ((!instructor && !learner) || (input.instructorId && !instructor) || (input.learnerId && !learner)) {
    throw new SampleError('INVALID_ASSIGNEE', 'Choose an existing instructor or learner.')
  }
  if (instructor) Object.assign(fine, { instructorId: instructor.id, instructorName: instructor.fullName })
  if (learner) Object.assign(fine, { learnerId: learner.id, learnerName: learner.fullName })
  fine.tracedBy = 'staff'
  fine.traceBasis = 'manual'
  return fine
}

export function addPaper(id: number, input: { title: string; expiresOn?: string }) {
  const vehicle = demoVehicle(id)
  const paper = { id: newId(), title: input.title, expiresOn: input.expiresOn ?? null, fileId: null, filename: null }
  vehicle.papers.unshift(paper)
  vehicle.papers.sort((a, b) => (a.expiresOn ?? '9999').localeCompare(b.expiresOn ?? '9999'))
  if (paper.expiresOn && (!vehicle.nearestPaperExpiry || paper.expiresOn < vehicle.nearestPaperExpiry)) {
    vehicle.nearestPaperExpiry = paper.expiresOn
  }
  return paper
}

export function addService(id: number, input: { serviceDate: string; description: string; costPaise: number; nextServiceDueOn?: string }) {
  const vehicle = demoVehicle(id)
  const { nextServiceDueOn, ...record } = input
  const service = { ...record, id: newId() }
  vehicle.services.unshift(service)
  vehicle.services.sort((a, b) => b.serviceDate.localeCompare(a.serviceDate))
  if (nextServiceDueOn) vehicle.nextServiceDueOn = nextServiceDueOn
  vehicle.totals.servicePaise += service.costPaise
  vehicle.totals.totalPaise += service.costPaise
  return service
}

export function addFuel(id: number, input: { fuelDate: string; costPaise: number; note?: string }) {
  const vehicle = demoVehicle(id)
  const fuel = { ...input, id: newId(), note: input.note ?? '' }
  vehicle.fuel.unshift(fuel)
  vehicle.fuel.sort((a, b) => b.fuelDate.localeCompare(a.fuelDate))
  vehicle.totals.fuelPaise += fuel.costPaise
  vehicle.totals.totalPaise += fuel.costPaise
  return fuel
}
