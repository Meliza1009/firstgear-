import { ArrowLeft, CreditCard, Money, Plus, QrCode } from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useParams } from 'react-router-dom'
import { addCharge, getInvoice, recordPayment, type Charge, type Invoice, type PaymentMethod } from '../../api/billing'
import { apiError, errorMessage } from '../../api/client'
import { BillingError, BillDetails, PrintBill } from '../../components/Invoices'
import { Alert, Button, Card, ChoiceField, Modal, PageHeader, PageSpinner, SelectField, TextField, useToast } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { formatPaise, formatPlainDate } from '../../lib/format'
import { applyServerErrors } from '../../lib/forms'

const choices = [
  { value: 'cash', label: 'Cash', icon: Money },
  { value: 'card', label: 'Card', icon: CreditCard },
  { value: 'upi', label: 'UPI', icon: QrCode },
]

function paise(value: string) {
  const [whole, fraction = ''] = value.trim().split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

interface Entry {
  amount: string
  method: PaymentMethod
  reference: string
  category: Charge['category']
  description: string
}

type Action = 'payment' | 'charge'

function EntryDialog({ action, bill, close, saved }: { action: Action; bill: Invoice; close: () => void; saved: () => void }) {
  const payment = action === 'payment'
  const [balance, setBalance] = useState(bill.totals.balancePaise)
  const toast = useToast()
  const pending = useRef<{ signature: string; clientRef: string } | null>(null)
  const { register, handleSubmit, setError, watch, formState: { errors, isSubmitting } } = useForm<Entry>({
    defaultValues: { amount: '', method: 'cash', category: 'licence_service', description: '', reference: '' },
  })

  async function submit(values: Entry) {
    if (isSubmitting) return
    const amountPaise = paise(values.amount)
    try {
      if (payment) {
        const input = { invoiceId: bill.id, amountPaise, method: values.method, reference: values.reference.trim() }
        const signature = JSON.stringify(input)
        // Keep the key after an uncertain network outcome. An edited payment starts a fresh submission.
        if (pending.current?.signature !== signature) {
          pending.current = { signature, clientRef: crypto.randomUUID?.() ?? crypto.getRandomValues(new Uint32Array(4)).join('-') }
        }
        const result = await recordPayment({ ...input, clientRef: pending.current.clientRef })
        toast.success(`${formatPaise(amountPaise)} received · ${result.payment.receiptNo}`)
      } else {
        await addCharge(bill.id, { amountPaise, description: values.description.trim(), category: values.category })
        toast.success('Charge added to bill')
      }
      saved()
    } catch (error) {
      const issue = apiError(error)
      if (issue?.code === 'EXCEEDS_BALANCE') {
        const left = (issue.details as { balancePaise?: number })?.balancePaise
        if (typeof left === 'number') setBalance(left)
        setError('amount', { message: errorMessage(error) })
      } else if (!applyServerErrors(error, setError, (path) => path === 'amountPaise' ? 'amount' : path)) {
        setError('root', { message: errorMessage(error) })
      }
    }
  }

  const title = payment ? 'Record payment' : 'Add charge'
  return (
    <Modal open busy={isSubmitting} title={title} onClose={close}>
      <form noValidate onSubmit={handleSubmit(submit)} className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-brand-50 px-4 py-3 text-brand-950">
          <span className="font-semibold wrap-anywhere">{bill.learnerName}</span>
          <span className="font-medium">{formatPaise(balance)} due</span>
        </div>
        {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}
        {payment ? (
          <ChoiceField label="Payment method" choices={choices} input={register('method')} error={errors.method?.message} />
        ) : (
          <SelectField label="Type of charge" error={errors.category?.message} {...register('category')}>
            <option value="licence_service">Licence service</option>
            <option value="government_fee">Government fee</option>
          </SelectField>
        )}
        <TextField label="Amount (₹)" inputMode="decimal" placeholder="0.00" autoComplete="off" error={errors.amount?.message}
          hint={payment ? 'Full or part payment' : watch('category') === 'government_fee' ? 'No GST on government fees.' : 'Enter the amount including GST.'}
          {...register('amount', { required: 'Enter an amount', validate: (value) => {
            if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim()) || paise(value) < 1) return 'Enter a positive amount with up to two decimal places.'
            if (paise(value) > 2147483647) return 'This amount is too large.'
            return !payment || paise(value) <= balance || `Enter at most ${formatPaise(balance)}.`
          } })} />
        {payment ? (
          <TextField label="Reference (optional)" error={errors.reference?.message} {...register('reference')} />
        ) : (
          <TextField label="Description" error={errors.description?.message} {...register('description', {
            validate: (value) => !!value.trim() || 'Enter a description',
          })} />
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={close} disabled={isSubmitting}>Cancel</Button>
          <Button type="submit" loading={isSubmitting}>{title}</Button>
        </div>
      </form>
    </Modal>
  )
}

function OfficeBill({ id }: { id: number }) {
  const details = useLoad(() => getInvoice(id), [id])
  const [action, setAction] = useState<Action | null>(null)
  if (details.error) return <BillingError message={details.error} reload={details.reload} />
  const bill = details.data
  if (!bill || details.loading) return <PageSpinner label="Loading bill" />
  return (
    <>
      <PageHeader title={bill.invoiceNo} actions={<PrintBill id={id} />} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_17rem] xl:grid-cols-[minmax(0,1fr)_20rem]">
        <aside className="rounded-2xl bg-white p-5 shadow-surface ring-1 ring-gray-200 lg:col-start-2 lg:row-start-1">
          <p className="text-sm font-medium text-gray-600">Billed to</p>
          <Link to={`/office/learners/${bill.learnerId}`} className="text-xl font-semibold wrap-anywhere text-brand-700 hover:underline">
            {bill.learnerName}
          </Link>
          <p className="mt-1 text-[15px] text-gray-600">Issued {formatPlainDate(bill.issuedOn)}</p>
          <p className="mt-5 border-t border-gray-200 pt-4 text-sm font-medium text-gray-600">Balance due</p>
          <p className="mb-5 text-3xl font-bold tabular-nums">{formatPaise(bill.totals.balancePaise)}</p>
          {bill.totals.balancePaise > 0
            ? <Button block onClick={() => setAction('payment')}><Money size={20} aria-hidden /> Record payment</Button>
            : <Alert tone="success">Paid in full</Alert>}
          <Button block variant="secondary" className="mt-3" onClick={() => setAction('charge')}>
            <Plus size={18} aria-hidden /> Add charge
          </Button>
        </aside>
        <Card><BillDetails invoice={bill} /></Card>
      </div>
      {action && <EntryDialog bill={bill} action={action} close={() => setAction(null)} saved={() => { setAction(null); details.reload() }} />}
    </>
  )
}

export default function InvoicePage() {
  const { invoiceId } = useParams()
  const id = Number(invoiceId)
  return (
    <>
      <Link to="/office/billing" className="mb-3 inline-flex items-center gap-2 rounded text-sm font-semibold text-brand-700 hover:underline">
        <ArrowLeft aria-hidden /> Back to bills
      </Link>
      {Number.isSafeInteger(id) && id > 0 ? <OfficeBill key={id} id={id} /> : <Alert tone="danger">Invalid bill number.</Alert>}
    </>
  )
}
