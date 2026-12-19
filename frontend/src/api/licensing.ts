import { addDays, daysFromToday, formatDayTime, formatPaise, puneDate, schoolNow } from '../lib/format'
import type { VehicleType } from '../types'
import { api, errorCode, SampleError } from './client'
import { demoDocumentKinds } from './documents'
import { addDemoNotice } from './notifications'
import { orSample } from './sample'
import { courses, demoAccounts, demoEnrolments, learners, lessons, newId, puneIso, SAMPLE_USERS, settings } from './sample-data'
import { demoFleet, demoVehicleBlocked } from './sample-fleet'

type Outcome = 'passed' | 'failed'

interface DrivingTest {
  id: number
  attemptNo: number
  startsAt: string
  endsAt: string
  vehicleId: number | null
  needsReschedule: boolean
  outcome: Outcome | 'scheduled'
  recordedAt?: string
}

export interface LicenceTracker {
  learnerId: number
  learnerName: string
  learnerCode: string
  enrolmentId: number
  vehicleType: VehicleType
  documents: string[]
  llTestOn: string | null
  licenceNumber: string | null
  issuedOn: string | null
  earliestTestOn: string | null
  expiresOn: string | null
  daysToExpiry: number | null
  stage: string
  flags: string[]
  test: DrivingTest | null
}

export interface TestCar {
  vehicleId: number
  label: string
  practiceMinutes: number
  free: boolean
}

interface Readiness {
  learner: { id: number; fullName: string; learnerCode: string }
  llTestOn: string
  attempts: number
  latestPercent: number | null
  status: 'ready' | 'not_ready' | 'not_assessed'
}

interface LicenceInput {
  issuedOn: string
  licenceNumber?: string
  vehicleType: VehicleType
}

interface TestInput {
  startsAt: string
  vehicleId?: number
}

interface OutcomeResult {
  test: DrivingTest
  next: { earliestRetestOn: string; licenceExpiresOn: string } | null
}

export const listTracker = () => orSample(
  async () => (await api.get<LicenceTracker[]>('/licence-tracker')).data,
  demoTracker,
)

export function getLicence(learnerId: number): Promise<LicenceTracker | null> {
  return orSample(async () => {
    try {
      return (await api.get<LicenceTracker>(`/learners/${learnerId}/licence`)).data
    } catch (error) {
      // Learners with no tracked course (e.g. refresher only) have no licence row.
      if (errorCode(error) === 'NOT_FOUND') return null
      throw error
    }
  }, () => demoTracker().find(row => row.learnerId === learnerId) ?? null)
}

export function theoryReadiness(from: string, to: string) {
  return orSample<Readiness[]>(
    async () => (await api.get<Readiness[]>('/readiness', { params: { from, to } })).data,
    async () => {
      const { quizHistory } = await import('./training')
      const results: Readiness[] = []
      for (const { learnerId: id, learnerName: fullName, learnerCode, llTestOn } of demoTracker()) {
        if (!llTestOn || llTestOn < from || llTestOn > to) continue
        const attempts = await quizHistory(id)
        const latest = attempts[0]
        const latestPercent = latest ? 100 * latest.score / latest.total : null
        results.push({
          learner: { id, fullName, learnerCode }, llTestOn, attempts: attempts.length, latestPercent,
          status: latestPercent === null ? 'not_assessed' : latestPercent >= Number(settings.quiz_ready_percent) ? 'ready' : 'not_ready',
        })
      }
      return results.sort((a, b) => a.llTestOn.localeCompare(b.llTestOn))
    },
  )
}

export function setTheoryDate(enrolmentId: number, llTestOn: string) {
  return orSample(
    async () => { await api.patch(`/enrolments/${enrolmentId}`, { llTestOn }) },
    () => { theoryDates.set(enrolmentId, llTestOn) },
  )
}

export function addLicence(learnerId: number, input: LicenceInput) {
  return orSample(
    async () => { await api.post(`/learners/${learnerId}/licences`, input) },
    () => {
      const key = `${learnerId}-${input.vehicleType}`
      const existing = licences.get(key)
      if (existing?.issuedOn === input.issuedOn) throw new SampleError('LICENCE_ALREADY_RECORDED', 'This issue date is already recorded.')
      if (!existing || existing.issuedOn < input.issuedOn) licences.set(key, input)
    },
  )
}

export function listTestCars(row: LicenceTracker, startsAt: string) {
  return orSample(
    async () => (await api.get<TestCar[]>(`/enrolments/${row.enrolmentId}/test-cars`, { params: { startsAt } })).data,
    () => demoCars(row, startsAt),
  )
}

export function saveTest(row: LicenceTracker, input: TestInput) {
  const moveId = row.test?.outcome === 'scheduled' ? row.test.id : null
  return orSample<number | undefined>(async () => {
    const url = moveId ? `/driving-tests/${moveId}/move` : '/driving-tests'
    const body = moveId ? input : { ...input, enrolmentId: row.enrolmentId }
    return (await api.post<{ balancePaise: number }>(url, body)).data.balancePaise
  }, async () => {
    await saveDemoTest(row, input, moveId)
    return undefined
  })
}

export function cancelTest(testId: number) {
  return orSample(
    async () => { await api.delete(`/driving-tests/${testId}`) },
    () => {
      const test = scheduledTest(testId)
      demoTests.splice(demoTests.indexOf(test), 1)
      notifyLearner(test.enrolmentId, 'cancelled', 'Driving test called off', `Your test on ${formatDayTime(test.startsAt)} was cancelled.`)
    },
  )
}

export function recordOutcome(row: LicenceTracker, outcome: Outcome) {
  const testId = row.test!.id
  return orSample<OutcomeResult>(
    async () => (await api.post<OutcomeResult>(`/driving-tests/${testId}/outcome`, { outcome })).data,
    () => {
      const test = scheduledTest(testId)
      if (Date.parse(test.startsAt) > schoolNow().getTime()) throw new SampleError('TEST_NOT_STARTED', 'The test has not started yet.')
      test.outcome = outcome
      test.recordedAt = schoolNow().toISOString()
      if (outcome === 'passed') {
        demoEnrolments.find(e => e.id === row.enrolmentId)!.status = 'completed'
        const alternatives = courses.filter(c => !demoEnrolments.some(e => e.learnerId === row.learnerId && e.courseId === c.id))
        const other = alternatives.length ? ` Other courses include ${alternatives.map(c => c.name).join(', ')}.` : ''
        notifyLearner(row.enrolmentId, outcome, 'You passed your driving test', `Please review your course.${other}`)
      } else {
        const price = formatPaise(Number(settings.extra_lesson_price_paise))
        notifyLearner(row.enrolmentId, outcome, 'Driving test result', `You did not pass this time. You can book extra lessons for ${price} each.`)
      }
      return { test, next: outcome === 'failed' ? { earliestRetestOn: addDays(puneDate(), 1), licenceExpiresOn: row.expiresOn! } : null }
    },
  )
}

export function addReview(input: { enrolmentId: number; rating: number; comment?: string }): Promise<void> {
  return orSample(
    async () => { await api.post('/reviews', input) },
    () => {
      if (!demoTests.some(t => t.enrolmentId === input.enrolmentId && t.outcome === 'passed')) {
        throw new SampleError('NOT_PASSED', 'You can review your course after passing the driving test.')
      }
      if (reviewed.has(input.enrolmentId)) throw new SampleError('ALREADY_REVIEWED', 'You’ve already reviewed this course.')
      reviewed.set(input.enrolmentId, input)
    },
  )
}

// In-memory demo state mirrors a licence per learner and vehicle type, and tests per course.
const today = puneDate()
const reviewed = new Map<number, { rating: number; comment?: string }>()
const theoryDates = new Map([[10, addDays(today, 4)]])
const licences = new Map<string, LicenceInput>()
for (const [id, daysAgo] of [[1, 45], [7, 29], [8, 162], [9, 60]]) {
  licences.set(`${id}-car`, { issuedOn: addDays(today, -daysAgo), licenceNumber: `DEMO-LL-${id}`, vehicleType: 'car' })
}

export const demoTests: (DrivingTest & { enrolmentId: number })[] = [
  { id: 1, enrolmentId: 1, outcome: 'scheduled', vehicleId: 3, startsAt: puneIso(addDays(today, -2), 600), endsAt: puneIso(addDays(today, -2), 720), attemptNo: 1, needsReschedule: false },
  { id: 2, enrolmentId: 9, outcome: 'failed', vehicleId: 3, startsAt: puneIso(addDays(today, -3), 540), endsAt: puneIso(addDays(today, -3), 660), attemptNo: 1, needsReschedule: false },
]

export function getDemoTests() {
  return demoTests.map(test => {
    const learnerId = demoEnrolments.find(e => e.id === test.enrolmentId)!.learnerId
    return { ...test, learnerId, learnerName: learners.find(l => l.id === learnerId)!.fullName }
  })
}

function notifyLearner(enrolmentId: number, kind: string, title: string, body: string) {
  const learnerId = demoEnrolments.find(e => e.id === enrolmentId)?.learnerId
  const user = [...SAMPLE_USERS, ...demoAccounts.map(account => account.user)].find(u => u.learnerId === learnerId)
  if (user) addDemoNotice(user.id, {
    kind: `test_${kind}`, title, body,
    link: kind === 'passed' ? `/learner/review?enrolmentId=${enrolmentId}` : '/learner/licence',
  })
}

function scheduledTest(id: number) {
  const test = demoTests.find(t => t.id === id && t.outcome === 'scheduled')
  if (!test) throw new SampleError('OUTCOME_ALREADY_RECORDED', 'This test is no longer scheduled.')
  return test
}

// PostgreSQL clamps the last day when adding six calendar months (31 Aug → 28/29 Feb).
function demoExpiry(issuedOn: string) {
  const [year, month, day] = issuedOn.split('-').map(Number)
  const last = new Date(Date.UTC(year, month + 6, 0))
  last.setUTCDate(Math.min(day, last.getUTCDate()))
  return last.toISOString().slice(0, 10)
}

function demoStage(row: Omit<LicenceTracker, 'stage'>) {
  if (row.test?.outcome === 'passed') return 'Passed'
  if (row.test?.outcome === 'failed') return 'Failed, needs new test date'
  if (row.test) return 'Test booked'
  if (row.expiresOn && row.earliestTestOn) {
    if (row.expiresOn < puneDate()) return 'Licence expired'
    return row.earliestTestOn > puneDate() ? 'Waiting (30 days)' : 'Eligible for test'
  }
  if (row.llTestOn) return 'Learner’s licence test scheduled'
  return row.documents.length === 3 ? 'Documents collected' : 'Documents pending'
}

function demoTracker(): LicenceTracker[] {
  return learners.flatMap(learner => {
    const tracked = demoEnrolments.filter(e => e.learnerId === learner.id && !courses.find(c => c.id === e.courseId)?.forLicenceHolders)
    const course = tracked.findLast(e => e.status === 'active') ?? tracked.at(-1)
    if (!course) return []
    const licence = licences.get(`${learner.id}-${course.vehicleType}`)
    const expiresOn = licence && demoExpiry(licence.issuedOn)
    const daysToExpiry = expiresOn ? daysFromToday(expiresOn) : null
    const test = demoTests.findLast(t => t.enrolmentId === course.id) ?? null
    const expiring = daysToExpiry !== null && daysToExpiry >= 0 && daysToExpiry <= Number(settings.licence_reminder_days) && test?.outcome !== 'passed'
    const row = {
      learnerId: learner.id, learnerCode: learner.learnerCode, learnerName: learner.fullName,
      enrolmentId: course.id, vehicleType: course.vehicleType, llTestOn: theoryDates.get(course.id) ?? null,
      licenceNumber: licence?.licenceNumber ?? null, issuedOn: licence?.issuedOn ?? null,
      earliestTestOn: licence ? addDays(licence.issuedOn, 30) : null, expiresOn: expiresOn ?? null,
      daysToExpiry, test, flags: expiring ? ['LICENCE_EXPIRING'] : [],
      documents: demoDocumentKinds(learner.id),
    }
    return [{ ...row, stage: demoStage(row) }]
  })
}

function overlaps(a: { startsAt: string; endsAt: string }, startsAt: string, endsAt: string) {
  return Date.parse(a.startsAt) < Date.parse(endsAt) && Date.parse(a.endsAt) > Date.parse(startsAt)
}

const endTime = (startsAt: string) => new Date(Date.parse(startsAt) + Number(settings.test_block_minutes) * 60000).toISOString()

async function demoCars(row: LicenceTracker, startsAt: string): Promise<TestCar[]> {
  const enrolment = demoEnrolments.find(e => e.id === row.enrolmentId)
  if (!courses.find(c => c.id === enrolment?.courseId)?.includesLicenceHelp) return []
  const endsAt = endTime(startsAt)
  return demoFleet.filter(v => v.vehicleType === row.vehicleType && v.isActive).map(v => ({
    vehicleId: v.id,
    label: v.label,
    practiceMinutes: lessons.filter(l => l.learnerId === row.learnerId && l.status === 'completed' && l.vehicleId === v.id)
      .reduce((sum, l) => sum + ('actualMinutes' in l && typeof l.actualMinutes === 'number' ? l.actualMinutes : (Date.parse(l.endsAt) - Date.parse(l.startsAt)) / 60000), 0),
    free: !demoVehicleBlocked(v.id, { startsAt, endsAt })
      && !lessons.some(l => l.vehicleId === v.id && l.status === 'booked' && overlaps(l, startsAt, endsAt))
      && !demoTests.some(t => t.vehicleId === v.id && t.id !== row.test?.id && t.outcome === 'scheduled' && overlaps(t, startsAt, endsAt)),
  })).sort((a, b) => b.practiceMinutes - a.practiceMinutes || a.vehicleId - b.vehicleId)
}

async function saveDemoTest(row: LicenceTracker, { startsAt, vehicleId }: TestInput, moveId: number | null) {
  const date = puneDate(startsAt)
  if (!row.earliestTestOn || !row.expiresOn) throw new SampleError('NO_LICENCE', 'Record a learner’s licence first.')
  if (date < row.earliestTestOn) throw new SampleError('TEST_TOO_EARLY', 'Choose a later date.', { earliestTestOn: row.earliestTestOn })
  if (date > row.expiresOn) throw new SampleError('LICENCE_EXPIRED', 'Choose an earlier date.', { expiresOn: row.expiresOn })
  const endsAt = endTime(startsAt)
  const cars = await demoCars(row, startsAt)
  if (cars.length && !cars.some(c => c.vehicleId === vehicleId && c.free)) {
    throw new SampleError('VEHICLE_UNAVAILABLE', 'Choose an available car.', { alternatives: cars })
  }
  if (lessons.some(l => l.learnerId === row.learnerId && l.status === 'booked' && overlaps(l, startsAt, endsAt))
    || getDemoTests().some(t => t.learnerId === row.learnerId && t.id !== moveId && t.outcome === 'scheduled' && overlaps(t, startsAt, endsAt))) {
    throw new SampleError('LEARNER_BUSY', 'The learner already has a booking at that time.')
  }
  const booking = { startsAt, endsAt, vehicleId: vehicleId ?? null, needsReschedule: false }
  if (moveId) Object.assign(scheduledTest(moveId), booking)
  else demoTests.push({ ...booking, id: newId(), enrolmentId: row.enrolmentId, outcome: 'scheduled', attemptNo: (row.test?.attemptNo ?? 0) + 1 })
  const action = moveId ? 'moved' : 'booked'
  notifyLearner(row.enrolmentId, action, `Driving test ${action}`, `Your driving test is on ${formatDayTime(startsAt)}.`)
}
