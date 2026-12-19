import { formatPaise, puneDate, schoolNow } from '../lib/format'
import { me } from './auth'
import { api, SampleError } from './client'
import { getDemoTests } from './licensing'
import { orSample } from './sample'
import { courses, demoAccounts, demoEnrolments, learners, newId, SAMPLE_USERS, settings } from './sample-data'

export interface Totals {
  schoolPaise: number
  gstPaise: number
  governmentPaise: number
  totalPaise: number
  paidPaise: number
  balancePaise: number
}

interface Header {
  id: number
  invoiceNo: string
  issuedOn: string
  learnerId: number
  learnerName: string
  courseId?: number
}

export type InvoiceSummary = Header & Totals

export interface Due {
  learner: { id: number; fullName: string }
  billedPaise: number
  paidPaise: number
  balancePaise: number
  nextTestAt: string | null
}

interface Fee {
  amountPaise: number
  description: string
}

export type Charge = Fee & { category: 'licence_service' | 'government_fee' }
interface Line extends Fee { id: number; category: string }

export type PaymentMethod = 'cash' | 'card' | 'upi'
export interface Payment {
  invoiceId: number
  amountPaise: number
  method: PaymentMethod
  reference?: string
  clientRef: string
}

interface Receipt extends Omit<Payment, 'clientRef'> {
  id: number
  receiptNo: string
  receivedAt: string
}

export interface Invoice extends Header {
  lines: Line[]
  totals: Totals
  payments: Receipt[]
}

interface PaymentResult {
  payment: Receipt
  balancePaise: number
}

export const listInvoices = (learnerId?: number) => orSample(
  async () => (await api.get<InvoiceSummary[]>('/invoices', { params: { learnerId } })).data,
  async () => {
    const allowed = await demoReaders(learnerId)
    return Array.from(demoBills.values())
      .filter((bill) => !allowed || allowed.includes(bill.learnerId))
      .map(({ id, invoiceNo, learnerId, learnerName, issuedOn, courseId, totals }) => ({
        id, invoiceNo, learnerId, learnerName, issuedOn, courseId, ...totals,
      }))
      .sort((a, b) => b.issuedOn.localeCompare(a.issuedOn) || b.id - a.id)
  },
)

export const getInvoice = (id: number) => orSample(
  async () => (await api.get<Invoice>(`/invoices/${id}`)).data,
  async () => {
    const bill = demoInvoice(id)
    await demoReaders(bill.learnerId)
    return structuredClone(bill)
  },
)

export const getDues = () => orSample(
  async () => (await api.get<Due[]>('/dues')).data,
  async () => {
    await demoStaff()
    const dues = new Map<number, Due>()
    for (const { learnerId, learnerName, totals } of demoBills.values()) {
      const due = dues.get(learnerId) ?? {
        learner: { id: learnerId, fullName: learnerName }, billedPaise: 0, paidPaise: 0, balancePaise: 0, nextTestAt: null,
      }
      due.billedPaise += totals.totalPaise
      due.paidPaise += totals.paidPaise
      due.balancePaise += totals.balancePaise
      dues.set(learnerId, due)
    }
    const now = schoolNow().getTime()
    for (const test of getDemoTests()) {
      const row = dues.get(test.learnerId)
      if (!row || test.outcome !== 'scheduled' || test.needsReschedule || Date.parse(test.startsAt) < now) continue
      if (!row.nextTestAt || test.startsAt < row.nextTestAt) row.nextTestAt = test.startsAt
    }
    return [...dues.values()].filter((row) => row.balancePaise > 0).sort((a, b) => b.balancePaise - a.balancePaise)
  },
)

export const recordPayment = (payment: Payment) => orSample(
  async () => (await api.post<PaymentResult>('/payments', payment)).data,
  async () => {
    await demoStaff()
    return demoPayment(payment, schoolNow().toISOString())
  },
)

export const addCharge = (invoiceId: number, charge: Charge) => orSample(
  async () => (await api.post<Line>(`/invoices/${invoiceId}/lines`, charge)).data,
  async () => {
    await demoStaff()
    return appendFee(demoInvoice(invoiceId), charge, charge.category)
  },
)

export const printableInvoice = (id: number) => orSample(
  async () => (await api.get<string>(`/invoices/${id}/print`, { responseType: 'text' })).data,
  async () => demoPrint(await getInvoice(id)),
)

// Demo bills share the enrolment and learner records in this tab. Real account requests never use these records.
const demoBills = new Map<number, Invoice>()
const demoReceipts = new Map<string, PaymentResult>()

async function demoReaders(learnerId?: number) {
  const actor = await me()
  if (actor.role === 'office' || actor.role === 'owner') return learnerId ? [learnerId] : null
  const permitted = actor.role === 'learner' && actor.learnerId ? [actor.learnerId]
    : actor.role === 'parent' ? demoAccounts.find(row => row.user.id === actor.id)?.payingLearnerIds
      ?? (SAMPLE_USERS.some(user => user.id === actor.id) ? [1] : [])
    : []
  if (!permitted.length || (learnerId && !permitted.includes(learnerId))) throw new SampleError('FORBIDDEN', 'This bill is unavailable.')
  return learnerId ? [learnerId] : permitted
}

async function demoStaff() {
  const actor = await me()
  if (actor.role !== 'office' && actor.role !== 'owner') throw new SampleError('FORBIDDEN', 'Only school staff can manage bills.')
}

function demoInvoice(id: number) {
  const bill = demoBills.get(id)
  if (!bill) throw new SampleError('NOT_FOUND', 'This bill is unavailable.')
  return bill
}

function appendFee(bill: Invoice, fee: Fee, category: string): Line {
  const government = category === 'government_fee'
  const net = government ? fee.amountPaise : Math.round(fee.amountPaise * 10000 / (10000 + Number(settings.gst_rate_bp)))
  const tax = fee.amountPaise - net
  const line = { id: bill.lines.length + 1, category, description: fee.description, amountPaise: net }
  bill.lines.push(line)
  if (tax) bill.lines.push({ id: line.id + 1, category: 'gst', description: 'GST', amountPaise: tax })
  const totals = bill.totals
  if (government) totals.governmentPaise += net
  else totals.schoolPaise += net
  totals.gstPaise += tax
  totals.totalPaise += fee.amountPaise
  totals.balancePaise += fee.amountPaise
  return line
}

export function registerDemoBill(
  info: { id: number; invoiceNo: string; totalPaise: number }, learnerId: number,
  description: string, governmentFees: Fee[] = [], category = 'course_fee', courseId?: number, issuedOn = puneDate(),
) {
  const bill: Invoice = {
    id: info.id, invoiceNo: info.invoiceNo, learnerId, issuedOn, courseId,
    learnerName: learners.find((row) => row.id === learnerId)?.fullName ?? 'Learner',
    lines: [], payments: [],
    totals: { schoolPaise: 0, gstPaise: 0, governmentPaise: 0, totalPaise: 0, paidPaise: 0, balancePaise: 0 },
  }
  const amountPaise = info.totalPaise - governmentFees.reduce((sum, fee) => sum + fee.amountPaise, 0)
  appendFee(bill, { description, amountPaise }, category)
  for (const fee of governmentFees) appendFee(bill, fee, 'government_fee')
  demoBills.set(info.id, bill)
}

function demoPayment({ invoiceId, amountPaise, method, reference, clientRef }: Payment, receivedAt: string) {
  const existing = demoReceipts.get(clientRef)
  const { totals, payments } = demoInvoice(invoiceId)
  if (existing) {
    const old = existing.payment
    if (old.invoiceId !== invoiceId || old.amountPaise !== amountPaise || old.method !== method || old.reference !== reference) {
      throw new SampleError('CLIENT_REF_IN_USE', 'That payment reference is already in use.')
    }
    return { payment: old, balancePaise: totals.balancePaise }
  }
  if (amountPaise > totals.balancePaise) {
    throw new SampleError('EXCEEDS_BALANCE', 'This payment exceeds the remaining balance.', { balancePaise: totals.balancePaise })
  }
  const id = newId()
  const payment = { id, receiptNo: `RCP-${id}`, invoiceId, amountPaise, method, reference, receivedAt }
  payments.push(payment)
  totals.paidPaise += amountPaise
  totals.balancePaise -= amountPaise
  const result = { payment, balancePaise: totals.balancePaise }
  demoReceipts.set(clientRef, result)
  return result
}

for (const { id, learnerId, courseId, createdAt } of demoEnrolments) {
  const course = courses.find((entry) => entry.id === courseId)
  if (!course) continue
  registerDemoBill({ id, invoiceNo: `INV-${String(id).padStart(6, '0')}`, totalPaise: course.pricePaise },
    learnerId, course.name, [], 'course_fee', courseId, puneDate(createdAt))
  if (id !== 10) {
    demoPayment({
      invoiceId: id, clientRef: `demo-${id}`, method: id === 1 ? 'upi' : id === 7 ? 'cash' : 'card',
      amountPaise: id === 1 ? 525000 : course.pricePaise,
    }, createdAt)
  }
}

function demoPrint(bill: Invoice) {
  const { totals, learnerName, invoiceNo, issuedOn, lines, payments } = bill
  const escape = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  const row = (name: string, amount: number) => `<tr><td>${escape(name)}</td><td>${formatPaise(amount)}</td></tr>`
  const central = Math.floor(totals.gstPaise / 2)
  return `<!doctype html><html lang="en-IN"><meta charset="utf-8"><title>${escape(invoiceNo)}</title>
    <style>body{font:16px system-ui;color:#0b1e3c;margin:3rem}table{width:100%;border-collapse:collapse}
    td{padding:.6rem;border-bottom:1px solid #ddd;overflow-wrap:anywhere}td:last-child{text-align:right}
    tfoot{font-weight:bold}</style><h1>FirstGear Driving School</h1><p>Demo bill · ${escape(invoiceNo)} · ${issuedOn}</p>
    <h2>${escape(learnerName)}</h2><table>
    ${lines.filter((line) => line.category !== 'gst').map((line) => row(line.description, line.amountPaise)).join('')}
    <tfoot>${row('School fees', totals.schoolPaise)}${row('CGST', central)}${row('SGST', totals.gstPaise - central)}
    ${row('Government fees', totals.governmentPaise)}${row('Total', totals.totalPaise)}${row('Paid', totals.paidPaise)}
    ${row('Balance due', totals.balancePaise)}</tfoot></table>
    ${payments.length ? `<h2>Payments</h2><table>${payments.map((payment) => row(`${payment.receiptNo} · ${puneDate(payment.receivedAt)} · ${payment.method.toUpperCase()}`, payment.amountPaise)).join('')}</table>` : ''}</html>`
}
