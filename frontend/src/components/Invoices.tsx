import { ArrowRight, CheckCircle, Printer, Receipt, Wallet } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getInvoice, listInvoices, printableInvoice, type Invoice, type InvoiceSummary, type PaymentMethod } from '../api/billing'
import { errorCode, errorMessage } from '../api/client'
import { useAuth } from '../auth/context'
import { useLoad } from '../hooks/useLoad'
import { formatPaise, formatPlainDate, formatTime, puneDate } from '../lib/format'
import { Alert, Badge, Button, Card, Empty, PageSpinner, Sheet, useToast } from './ui'

const methods: Record<PaymentMethod, string> = { cash: 'Cash', card: 'Card', upi: 'UPI' }

export function BillingError({ message, reload }: { message: string; reload: () => void }) {
  return (
    <Alert tone="danger">
      {message}
      <div className="mt-3"><Button variant="secondary" size="sm" onClick={reload}>Try again</Button></div>
    </Alert>
  )
}

export function BillStatus({ bill }: { bill: InvoiceSummary }) {
  if (bill.balancePaise === 0) return <Badge tone="success">Paid</Badge>
  return bill.paidPaise > 0 ? <Badge tone="warning">Part paid</Badge> : <Badge>Unpaid</Badge>
}

/** Load the authenticated print page without putting any credentials in the URL. */
export function PrintBill({ id }: { id: number }) {
  const [printing, setPrinting] = useState(false)
  const toast = useToast()
  async function print() {
    setPrinting(true)
    try {
      const html = await printableInvoice(id)
      const frame = document.createElement('iframe')
      frame.className = 'fixed bottom-0 left-0 size-0 border-0'
      frame.title = 'Print bill'
      frame.setAttribute('sandbox', 'allow-same-origin allow-modals')
      frame.onload = () => {
        const win = frame.contentWindow
        if (!win) return frame.remove()
        win.onafterprint = () => frame.remove()
        win.print()
        // Some mobile browsers omit afterprint.
        window.setTimeout(() => frame.remove(), 120000)
      }
      frame.srcdoc = html
      document.body.append(frame)
    } catch (error) {
      toast.error(errorMessage(error, 'Could not load the printable bill.'))
    } finally {
      setPrinting(false)
    }
  }
  return (
    <Button variant="secondary" loading={printing} onClick={print}>
      <Printer size={20} aria-hidden /> Print bill
    </Button>
  )
}

function Amount({ name, paise }: { name: string; paise: number }) {
  return <div className="flex justify-between gap-3"><dt>{name}</dt><dd className="tabular-nums">{formatPaise(paise)}</dd></div>
}

export function BillDetails({ invoice }: { invoice: Invoice }) {
  const { lines, payments, totals } = invoice
  const central = Math.floor(totals.gstPaise / 2)
  return (
    <div className="space-y-6 wrap-anywhere">
      <section>
        <h2 className="text-xl font-semibold">Bill details</h2>
        <ul className="mt-2 divide-y divide-gray-100">
          {lines.filter((line) => line.category !== 'gst').map((line) => (
            <li key={line.id} className="flex items-start justify-between gap-3 py-3">
              <div>
                <p className="font-medium text-gray-950">{line.description}</p>
                <p className="text-sm text-gray-600">{line.category === 'government_fee' ? 'Government fee · No GST' : 'School fee before tax'}</p>
              </div>
              <span className="shrink-0 font-semibold tabular-nums">{formatPaise(line.amountPaise)}</span>
            </li>
          ))}
        </ul>
        <dl className="space-y-2 border-t border-gray-200 pt-4 text-[15px] text-gray-700">
          <Amount name="School fees" paise={totals.schoolPaise} />
          <Amount name="CGST" paise={central} />
          <Amount name="SGST" paise={totals.gstPaise - central} />
          <Amount name="Government fees" paise={totals.governmentPaise} />
          <div className="space-y-2 border-t border-gray-200 pt-3 font-semibold text-gray-950">
            <Amount name="Total" paise={totals.totalPaise} />
            <Amount name="Paid" paise={totals.paidPaise} />
          </div>
          <div className="rounded-xl bg-brand-50 p-3 text-lg font-bold text-brand-800">
            <Amount name="Balance due" paise={totals.balancePaise} />
          </div>
        </dl>
      </section>
      <section>
        <h2 className="mb-3 text-xl font-semibold">Payments</h2>
        {!payments.length && <p className="text-[15px] text-gray-600">No payments recorded.</p>}
        <ul className="divide-y divide-gray-100">
          {payments.map((payment) => (
            <li key={payment.id} className="flex items-start gap-2 py-3 first:pt-0">
              <CheckCircle className="mt-0.5 size-5 shrink-0 text-emerald-700" weight="fill" aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{methods[payment.method]} · {payment.receiptNo}</p>
                <p className="text-sm text-gray-600">{formatPlainDate(puneDate(payment.receivedAt))} · {formatTime(payment.receivedAt)}</p>
                {payment.reference && <p className="text-sm text-gray-600">Ref. {payment.reference}</p>}
              </div>
              <span className="font-semibold tabular-nums">{formatPaise(payment.amountPaise)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function ReadBill({ bill, onClose }: { bill: InvoiceSummary; onClose: () => void }) {
  const detail = useLoad(() => getInvoice(bill.id), [bill.id])
  return (
    <Sheet open title={bill.invoiceNo} description={`${bill.learnerName} · ${formatPlainDate(bill.issuedOn)}`}
      onClose={onClose} footer={<PrintBill id={bill.id} />}>
      {detail.error ? <BillingError message={detail.error} reload={detail.reload} /> :
        detail.data ? <BillDetails invoice={detail.data} /> : <PageSpinner />}
    </Sheet>
  )
}

function LearnerBills({ learnerId }: { learnerId: number }) {
  const { user } = useAuth()
  const [selected, setSelected] = useState<InvoiceSummary | null>(null)
  const staff = user?.role === 'owner' || user?.role === 'office'
  const list = useLoad(async () => {
    try {
      return await listInvoices(learnerId)
    } catch (error) {
      if (user?.role === 'parent' && errorCode(error) === 'FORBIDDEN') return null
      throw error
    }
  }, [learnerId, user?.role])
  if (list.loading) return <PageSpinner label="Loading bills" />
  if (list.error) return <BillingError message={list.error} reload={list.reload} />
  if (!list.data) return null
  if (!list.data.length) return <Empty icon={Receipt} title="No bills yet">Bills will appear here once issued.</Empty>
  const balance = list.data.reduce((sum, b) => sum + b.balancePaise, 0)
  const paid = list.data.reduce((sum, b) => sum + b.paidPaise, 0)
  return (
    <Card>
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
          <Wallet size={25} weight="duotone" aria-hidden />
        </span>
        <div>
          <h2 className="text-sm font-medium text-gray-600">Balance due</h2>
          <p className="text-2xl font-bold tabular-nums">{formatPaise(balance)}</p>
        </div>
        <div className="ml-auto text-right">
          <p className="text-sm text-gray-600">Paid</p>
          <p className="font-semibold tabular-nums">{formatPaise(paid)}</p>
        </div>
      </div>
      <h3 className="mt-6 mb-2 text-lg font-semibold">Bills</h3>
      <ul className="divide-y divide-gray-200">
        {list.data.map((bill) => {
          const style = 'flex w-full items-center gap-2 rounded-xl py-4 text-left transition-colors hover:bg-brand-50 sm:px-3'
          const content = (
            <>
              <div className="min-w-0 flex-1">
                <p className="font-semibold wrap-anywhere text-brand-700">{bill.invoiceNo}</p>
                <p className="mt-1 text-sm text-gray-600">{formatPlainDate(bill.issuedOn)}</p>
              </div>
              <div className="text-right">
                <p className="mb-1 font-semibold tabular-nums">{formatPaise(bill.totalPaise)}</p>
                <BillStatus bill={bill} />
              </div>
              <ArrowRight className="size-5 shrink-0 text-brand-700" aria-hidden />
            </>
          )
          return (
            <li key={bill.id}>
              {staff ? <Link to={`/office/billing/${bill.id}`} className={style}>{content}</Link> :
                <button type="button" onClick={() => setSelected(bill)} className={style}>{content}</button>}
            </li>
          )
        })}
      </ul>
      {selected && <ReadBill bill={selected} onClose={() => setSelected(null)} />}
    </Card>
  )
}

export function Invoices({ learnerId }: { learnerId: number }) {
  return <LearnerBills key={learnerId} learnerId={learnerId} />
}
