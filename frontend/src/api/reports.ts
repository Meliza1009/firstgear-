import { addDays, dayOfMonth, puneDate, schoolNow } from '../lib/format'
import { getInvoice, listInvoices } from './billing'
import { api, SampleError } from './client'
import { getDemoTests } from './licensing'
import { orSample } from './sample'
import { courses, enquiries, lessons } from './sample-data'
import { demoFleet } from './sample-fleet'
import { demoInstructors } from './shifts'

export type Period = 'today' | 'week' | 'month'
export interface OwnerReport {
  period: Period
  from: string
  to: string
  generatedAt: string
  income: {
    bySource: { course_fee: number; extra_lesson: number; licence_service: number; refresher: number }
    byCourse: { courseId: number; name: string; amountPaise: number }[]
    gstPaise: number
    governmentFeesPaise: number
  }
  collected: { cash: number; card: number; upi: number }
  outstandingPaise: number
  vehicles: { vehicleId: number; label: string; servicePaise: number; fuelPaise: number; totalPaise: number; breakdowns: number }[]
  instructorPay: { instructorId: number; name: string; minutes: number; payPaise: number }[]
  firstTryPassRate: { passed: number; attempts: number; rate: number | null }
  enquiryConversion: { enrolled: number; enquiries: number; rate: number | null }
}

export function ownerReport(period: Period) {
  return orSample(async () => {
    const { data } = await api.get<OwnerReport>('/reports/owner', { params: { period } })
    if (data?.period !== period || !data.income || !data.collected) {
      throw new SampleError('REPORT_UNAVAILABLE', 'The school report is unavailable. Please try again later.')
    }
    return data
  }, () => demoReport(period))
}

export async function downloadReport(report: OwnerReport) {
  const blob = await orSample(async () => {
    const result = await api.get<Blob>('/reports/owner.csv', { params: { period: report.period }, responseType: 'blob' })
    if (!result.data.size || result.data.type.includes('html')) throw new SampleError('CSV_UNAVAILABLE', 'No report file was returned.')
    return result.data
  }, () => demoCsv(report))
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  link.href = url
  link.download = `FirstGear-${report.period}-${report.to}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function demoReport(period: Period): Promise<OwnerReport> {
  const to = puneDate()
  const weekday = schoolNow().toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' })
  const monday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(weekday)
  const from = addDays(to, period === 'today' ? 0 : period === 'week' ? -monday : 1 - dayOfMonth(to))
  const inPeriod = (date: string) => date >= from && date <= to
  const recent = enquiries.filter(item => inPeriod(puneDate(item.createdAt)))
  const enrolled = recent.filter(item => item.status === 'enrolled').length
  const attempts = getDemoTests().filter(test =>
    test.outcome !== 'scheduled' && test.attemptNo === 1 && inPeriod(puneDate(test.recordedAt ?? test.startsAt)),
  )
  const passed = attempts.filter(test => test.outcome === 'passed').length
  const vehicles = demoFleet.map(({ id, label, services, fuel, breakdowns }) => {
    const servicePaise = services.reduce((sum, item) => sum + (inPeriod(item.serviceDate) ? item.costPaise : 0), 0)
    const fuelPaise = fuel.reduce((sum, item) => sum + (inPeriod(item.fuelDate) ? item.costPaise : 0), 0)
    return {
      vehicleId: id, label, servicePaise, fuelPaise, totalPaise: servicePaise + fuelPaise,
      breakdowns: breakdowns.filter(item => item.kind === 'breakdown' && inPeriod(puneDate(item.startsAt))).length,
    }
  })
  const instructors = new Map<number, OwnerReport['instructorPay'][number]>()
  for (const row of lessons) {
    const completedAt = 'completedAt' in row && typeof row.completedAt === 'string' ? row.completedAt : row.startsAt
    if (row.status !== 'completed' || !inPeriod(puneDate(completedAt))) continue
    const instructor = instructors.get(row.instructorId) ?? { instructorId: row.instructorId, name: row.instructorName, minutes: 0, payPaise: 0 }
    const minutes = 'actualMinutes' in row ? Number(row.actualMinutes) : (Date.parse(row.endsAt) - Date.parse(row.startsAt)) / 60000
    instructor.minutes += minutes
    const hourly = 'payRatePaise' in row && typeof row.payRatePaise === 'number'
      ? row.payRatePaise
      : demoInstructors.find(i => i.id === row.instructorId)?.hourlyRatePaise ?? 30000
    instructor.payPaise += Math.round(minutes * hourly / 60)
    instructors.set(row.instructorId, instructor)
  }
  // Issued bills count toward income, receipts toward collections, and all unpaid balances toward dues.
  const bills = await listInvoices()
  const collected = { cash: 0, card: 0, upi: 0 }
  const income: OwnerReport['income'] = {
    bySource: { course_fee: 0, extra_lesson: 0, licence_service: 0, refresher: 0 },
    byCourse: courses.map(({ id, name }) => ({ courseId: id, name, amountPaise: 0 })),
    gstPaise: 0, governmentFeesPaise: 0,
  }
  for (const bill of bills) {
    const { payments, lines } = await getInvoice(bill.id)
    for (const receipt of payments) {
      if (inPeriod(puneDate(receipt.receivedAt))) collected[receipt.method] += receipt.amountPaise
    }
    if (!inPeriod(bill.issuedOn)) continue
    income.gstPaise += bill.gstPaise
    income.governmentFeesPaise += bill.governmentPaise
    const course = income.byCourse.find(row => row.courseId === bill.courseId)
    if (course) course.amountPaise += bill.schoolPaise
    for (const line of lines) {
      if (Object.hasOwn(income.bySource, line.category)) {
        income.bySource[line.category as keyof typeof income.bySource] += line.amountPaise
      }
    }
  }
  return {
    period, from, to, generatedAt: schoolNow().toISOString(), income, collected,
    outstandingPaise: bills.reduce((sum, bill) => sum + bill.balancePaise, 0),
    vehicles, instructorPay: [...instructors.values()],
    firstTryPassRate: { passed, attempts: attempts.length, rate: attempts.length ? passed / attempts.length : null },
    enquiryConversion: { enrolled, enquiries: recent.length, rate: recent.length ? enrolled / recent.length : null },
  }
}

function demoCsv(report: OwnerReport) {
  const { income, collected, outstandingPaise, vehicles, instructorPay, firstTryPassRate, enquiryConversion } = report
  const rows = [
    ['Metric', 'Total', 'Unit'], ['Period', report.period, ''], ['From', report.from, ''], ['To', report.to, ''],
    ['Sample data', 'Yes', ''],
    ...Object.entries(income.bySource).map(([source, value]) => [source, value, 'paise']),
    ...income.byCourse.map(row => ['Course ' + row.courseId, row.amountPaise, 'paise']),
    ['GST', income.gstPaise, 'paise'], ['Government fees', income.governmentFeesPaise, 'paise'],
    ...Object.entries(collected).map(([method, value]) => [method, value, 'paise']),
    ['Still owed', outstandingPaise, 'paise'], ['First-try pass rate', firstTryPassRate.rate ?? 'not available', 'ratio'],
    ['Enquiry conversion', enquiryConversion.rate ?? 'not available', 'ratio'],
    ['Fuel', vehicles.reduce((sum, row) => sum + row.fuelPaise, 0), 'paise'],
    ['Service', vehicles.reduce((sum, row) => sum + row.servicePaise, 0), 'paise'],
    ['Breakdowns', vehicles.reduce((sum, row) => sum + row.breakdowns, 0), 'count'],
    ['Teaching time', instructorPay.reduce((sum, row) => sum + row.minutes, 0), 'minutes'],
    ['Instructor pay', instructorPay.reduce((sum, row) => sum + row.payPaise, 0), 'paise'],
  ]
  return new Blob([rows.map(row => row.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })
}
