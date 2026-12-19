import { ArrowRight, CalendarBlank, MagnifyingGlass, Receipt, Wallet } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getDues, listInvoices, type Due, type InvoiceSummary } from '../../api/billing'
import { BillingError, BillStatus } from '../../components/Invoices'
import { Empty, PageHeader, PageSpinner } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { formatDayTime, formatPaise, formatPlainDate } from '../../lib/format'

const columns = 'grid grid-cols-[1fr_auto] gap-3 items-center px-4 py-4 sm:px-5 @2xl:grid-cols-[1.45fr_1fr_1fr_1fr_1fr_1.25rem]'

function BillRow({ bill }: { bill: InvoiceSummary }) {
  return (
    <Link to={`/office/billing/${bill.id}`} className={`${columns} transition-colors hover:bg-gray-50`}>
      <div>
        <p className="font-semibold wrap-anywhere text-gray-950">{bill.learnerName}</p>
        <p className="text-sm text-brand-700">{bill.invoiceNo}</p>
      </div>
      <span className="text-right text-sm text-gray-600 @2xl:text-left">{formatPlainDate(bill.issuedOn)}</span>
      <span><BillStatus bill={bill} /></span>
      <span className="text-right text-sm font-medium text-gray-600 @2xl:text-[15px]">
        <span className="@2xl:hidden">Total </span>{formatPaise(bill.totalPaise)}
      </span>
      <span className="text-right font-semibold @max-2xl:text-left"><span className="@2xl:hidden">Due </span>{formatPaise(bill.balancePaise)}</span>
      <ArrowRight className="size-5 justify-self-end text-brand-600" aria-label="View bill" />
    </Link>
  )
}

function DueRow({ due }: { due: Due }) {
  return (
    <Link to={`?learnerId=${due.learner.id}`} className={`${columns} transition-colors hover:bg-gray-50`}>
      <p className="font-semibold wrap-anywhere text-gray-950">{due.learner.fullName}</p>
      {due.nextTestAt ? <p className="flex items-center gap-1 text-sm font-medium text-amber-900">
        <CalendarBlank size={18} aria-hidden /> {formatDayTime(due.nextTestAt)}
      </p> : <span className="text-right text-sm text-gray-600 @2xl:text-left">No test booked</span>}
      <p><span className="text-gray-600 @2xl:hidden">Paid </span>{formatPaise(due.paidPaise)}</p>
      <p className="text-right text-gray-600"><span className="@2xl:hidden">Billed </span>{formatPaise(due.billedPaise)}</p>
      <p className="text-right font-semibold text-brand-700 @max-2xl:text-left"><span className="@2xl:hidden">Due </span>{formatPaise(due.balancePaise)}</p>
      <ArrowRight className="size-5 justify-self-end text-brand-600" aria-label="View learner bills" />
    </Link>
  )
}

function Directory({ learnerId, dues }: { learnerId?: number; dues: boolean }) {
  const [query, setQuery] = useState('')
  const state = useLoad(async () => dues ? getDues() : listInvoices(learnerId), [dues, learnerId])
  if (state.error) return <BillingError message={state.error} reload={state.reload} />
  if (!state.data) return <PageSpinner />
  const search = query.trim().toLowerCase()
  const filtered = state.data.filter((row) => {
    const label = 'learner' in row ? row.learner.fullName : `${row.learnerName} ${row.invoiceNo}`
    return label.toLowerCase().includes(search)
  })
  const balance = filtered.reduce((value, row) => value + row.balancePaise, 0)
  const term = dues ? 'learner' : 'bill'
  return (
    <section className="@container rounded-2xl bg-white shadow-surface ring-1 ring-gray-200">
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-5">
        <div>
          <h2 className="text-sm font-medium text-gray-600">Balance due · {filtered.length} {term}{filtered.length === 1 ? '' : 's'}</h2>
          <p className="text-[1.75rem] font-bold tracking-tight text-gray-950 tabular-nums">{formatPaise(balance)}</p>
        </div>
        <label className="relative w-full @xl:w-72">
          <MagnifyingGlass className="absolute top-3 left-3.5 size-5 text-gray-500" aria-hidden />
          <input type="search" className="h-11 w-full rounded-xl pr-3 pl-10 ring-1 ring-gray-300 ring-inset placeholder:text-gray-500"
            placeholder={dues ? 'Search learners' : 'Search learner or bill number'}
            aria-label="Search bills" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      {!filtered.length ? (
        <Empty icon={Receipt} title={search ? 'No matches' : dues ? 'All balances cleared' : 'No bills yet'}>
          {search ? 'Try another search.' : dues ? 'No learners have outstanding payments.' : 'New bills appear here when a learner enrols.'}
        </Empty>
      ) : (
        <>
          <div className={`${columns} hidden border-y border-gray-200 bg-gray-50 text-sm font-semibold text-gray-600 @2xl:grid`} aria-hidden>
            <span>Learner</span><span>{dues ? 'Next test' : 'Issued'}</span><span>{dues ? 'Paid' : 'Status'}</span>
            <span className="text-right">Billed</span><span className="text-right">Balance due</span>
          </div>
          <ul className="divide-y divide-gray-200 overflow-hidden rounded-b-2xl text-[15px] tabular-nums">
            {filtered.map((row) => 'learner' in row
              ? <li key={row.learner.id}><DueRow due={row} /></li>
              : <li key={row.id}><BillRow bill={row} /></li>)}
          </ul>
        </>
      )}
    </section>
  )
}

export default function BillingPage() {
  const [params] = useSearchParams()
  const dues = params.get('view') === 'dues'
  const id = Number(params.get('learnerId'))
  const learnerId = Number.isSafeInteger(id) && id > 0 ? id : undefined
  const tab = 'flex min-h-11 items-center gap-2 rounded-lg px-3.5 text-[15px] font-semibold text-gray-600 hover:text-brand-700 aria-[current=page]:bg-white aria-[current=page]:text-brand-700 aria-[current=page]:shadow-xs'
  return (
    <>
      <PageHeader title="Bills" actions={
        <nav className="flex rounded-xl bg-gray-200/80 p-1" aria-label="Billing views">
          <Link to="/office/billing" className={tab} aria-current={!dues && !learnerId ? 'page' : undefined}><Receipt size={19} aria-hidden /> All bills</Link>
          <Link to="?view=dues" className={tab} aria-current={dues ? 'page' : undefined}><Wallet size={19} aria-hidden /> Who owes</Link>
        </nav>
      } />
      {learnerId && <Link className="mb-4 inline-block font-semibold text-brand-700 hover:underline" to="?view=dues">Back to outstanding balances</Link>}
      <Directory key={params.toString()} learnerId={learnerId} dues={dues} />
    </>
  )
}
