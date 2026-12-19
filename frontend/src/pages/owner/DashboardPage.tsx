import { useState } from 'react'
import { CalendarBlank, CarProfile, DownloadSimple, Printer, Receipt, SteeringWheel, Wallet, ClockCountdown, type Icon } from '@phosphor-icons/react'
import { Pie, PieChart } from 'recharts'
import { errorMessage } from '../../api/client'
import { downloadReport, ownerReport, type OwnerReport, type Period } from '../../api/reports'
import { isDemoSession } from '../../api/sample'
import { Alert, Button, Card, PageHeader, Skeleton, useToast } from '../../components/ui'
import { Logo } from '../../components/Logo'
import { useLoad } from '../../hooks/useLoad'
import { formatPaise, formatPlainDate, formatTime } from '../../lib/format'
import './dashboard.css'

const periods = { today: 'Today', week: 'This week', month: 'This month' } as const
const percentage = new Intl.NumberFormat('en-IN', { style: 'percent', maximumFractionDigits: 1 })
const hours = (minutes: number) => minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`
const heading = 'text-xl font-semibold text-gray-950'
const panel = 'min-w-0 overflow-hidden rounded-2xl bg-white shadow-surface ring-1 ring-gray-200'
const control = 'rounded-lg px-3 py-2 text-sm font-semibold text-gray-600 transition hover:text-brand-700 aria-pressed:bg-white aria-pressed:text-brand-700 aria-pressed:shadow-xs aria-pressed:ring-1 aria-pressed:ring-gray-200'

function Metric({ icon: IconFor, label, amount, note, tone }: { icon: Icon; label: string; amount: number; note: string; tone: string }) {
  return (
    <div className="relative min-w-0 px-5 py-4 pl-[4.75rem] sm:pl-5 xl:py-5 xl:pl-[5.25rem]">
      <dt className="text-[15px] font-medium text-gray-600">
        <span className={`absolute top-1/2 left-5 grid size-11 -translate-y-1/2 place-items-center rounded-xl sm:static sm:mb-2 sm:translate-y-0 xl:absolute xl:left-6 xl:mb-0 xl:-translate-y-1/2 ${tone}`} aria-hidden>
          <IconFor size={25} weight="duotone" />
        </span>
        {label}
      </dt>
      <dd className="min-w-0">
        <strong className="block text-2xl tracking-tight wrap-anywhere text-gray-950 xl:text-[1.875rem]">{formatPaise(amount)}</strong>
        <span className="block text-sm text-gray-600">{note}</span>
      </dd>
    </div>
  )
}

function IncomeBars({ rows }: { rows: { name: string; amountPaise: number }[] }) {
  const total = rows.reduce((sum, row) => sum + row.amountPaise, 0)
  if (!total) return <p className="py-5 text-sm text-gray-600">No income billed in this period.</p>
  return (
    <ul className="space-y-3">
      {rows.map(({ name, amountPaise }) => (
        <li key={name}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-[15px]">
            <span className="text-gray-700">{name}</span>
            <span className="font-semibold">{formatPaise(amountPaise)}</span>
          </div>
          <div aria-hidden className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100 print:hidden">
            <div className="h-full rounded-full bg-brand-600" style={{ width: percentageWidth(amountPaise / total) }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

const percentageWidth = (value: number) => Math.min(100, Math.max(0, value * 100)) + '%'

function Income({ income }: { income: OwnerReport['income'] }) {
  const [source, setSource] = useState(false)
  const bySource = [
    { name: 'Course fees', amountPaise: income.bySource.course_fee },
    { name: 'Extra lessons', amountPaise: income.bySource.extra_lesson },
    { name: 'Refresher lessons', amountPaise: income.bySource.refresher },
    { name: 'Licence services', amountPaise: income.bySource.licence_service },
  ]
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className={heading}>Billed income</h2>
        <div role="group" aria-label="Group billed income" className="flex rounded-xl bg-gray-100 p-1 print:hidden">
          <button type="button" className={control} aria-pressed={!source} onClick={() => setSource(false)}>By course</button>
          <button type="button" className={control} aria-pressed={source} onClick={() => setSource(true)}>By source</button>
        </div>
      </div>
      <div className="print:grid print:grid-cols-2 print:gap-8">
        <div className={source ? 'hidden print:block' : ''}>
          <h3 className="mb-2 hidden font-semibold print:block">By course</h3>
          <IncomeBars rows={income.byCourse} />
        </div>
        <div className={!source ? 'hidden print:block' : ''}>
          <h3 className="mb-2 hidden font-semibold print:block">By source</h3>
          <IncomeBars rows={bySource} />
        </div>
      </div>
      <p className="mt-5 border-t border-gray-200 pt-3 text-sm text-gray-600">
        Excludes {formatPaise(income.gstPaise)} GST and {formatPaise(income.governmentFeesPaise)} in government fees.
      </p>
    </Card>
  )
}

function Collections({ collected }: { collected: OwnerReport['collected'] }) {
  const methods = [
    { name: 'UPI', amount: collected.upi, fill: '#2357e8' },
    { name: 'Card', amount: collected.card, fill: '#ff793c' },
    { name: 'Cash', amount: collected.cash, fill: '#68b9d8' },
  ]
  const total = collected.cash + collected.upi + collected.card
  return (
    <Card className="@container flex flex-col">
      <h2 className={heading}>Payment methods</h2>
      <p className="mt-1 text-sm text-gray-600">Money received during the selected period.</p>
      <div className="my-auto flex flex-col items-center gap-4 pt-5 @sm:flex-row @sm:gap-7">
        <div className="relative size-44 shrink-0 print:hidden" aria-hidden>
          <PieChart width={176} height={176} accessibilityLayer={false}>
            <Pie
              data={total ? methods : [{ name: 'No payments', amount: 1, fill: '#e1e6f0' }]}
              dataKey="amount" innerRadius={62} outerRadius={86} startAngle={90} endAngle={-270}
              isAnimationActive={false} strokeWidth={3}
            />
          </PieChart>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-sm text-gray-600">Collected</span>
            <strong className="max-w-27 text-center text-lg leading-tight tracking-tight wrap-anywhere text-gray-950">{formatPaise(total)}</strong>
          </div>
        </div>
        <dl className="w-full divide-y divide-gray-100 self-center text-[15px]">
          {methods.map(method => (
            <div key={method.name} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <dt className="flex items-center gap-2 font-medium text-gray-700">
                <span className="size-2.5 rounded-full" style={{ background: method.fill }} aria-hidden />
                {method.name}
              </dt>
              <dd className="font-semibold">{formatPaise(method.amount)}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  )
}

function Outcome({ name, rate, detail }: { name: string; rate: number | null; detail: string }) {
  return (
    <div className="px-5 py-5 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={heading}>{name}</h2>
        {rate === null ? <span className="font-medium text-gray-600">Not available</span> :
          <strong className="text-2xl tracking-tight text-brand-700">{percentage.format(rate)}</strong>}
      </div>
      <p className="mt-1 text-[15px] text-gray-600">{detail}</p>
      {rate !== null && (
        <div className="mt-3 h-2 rounded-full bg-gray-100 print:hidden" aria-hidden>
          <div className="h-full rounded-full bg-brand-500" style={{ width: percentageWidth(rate) }} />
        </div>
      )}
    </div>
  )
}

function Operations({ vehicles, instructorPay }: Pick<OwnerReport, 'vehicles' | 'instructorPay'>) {
  const [showAll, setShowAll] = useState(false)
  const fleet = [...vehicles].sort((a, b) => b.totalPaise - a.totalPaise || b.breakdowns - a.breakdowns)
  const staff = [...instructorPay].sort((a, b) => b.minutes - a.minutes)
  return (
    <div className="grid items-start gap-5 @5xl:grid-cols-[1.25fr_1fr]">
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2 p-5">
          <h2 className={`flex items-center gap-2 ${heading}`}><CarProfile className="text-brand-600" size={24} weight="duotone" aria-hidden />Fleet costs</h2>
          <span className="font-semibold text-gray-700">{formatPaise(fleet.reduce((sum, row) => sum + row.totalPaise, 0))}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="owner-table fleet-costs" aria-label="Vehicle expenses and breakdowns">
            <thead><tr><th>Vehicle</th><th>Fuel</th><th>Service</th><th>Breakdowns</th><th>Total</th></tr></thead>
            <tbody>
              {fleet.map((row, index) => (
                <tr key={row.vehicleId} className={!showAll && index >= 5 ? 'hidden print:table-row' : ''}>
                  <th scope="row">{row.label}</th>
                  <td><span className="hidden max-[520px]:block">Fuel</span>{formatPaise(row.fuelPaise)}</td>
                  <td><span className="hidden max-[520px]:block">Service</span>{formatPaise(row.servicePaise)}</td>
                  <td><span className="hidden max-[520px]:block">Breakdowns</span>{row.breakdowns}</td>
                  <td>{formatPaise(row.totalPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!fleet.length && <p className="p-5 text-gray-600">No vehicles on file.</p>}
        {fleet.length > 5 && (
          <button type="button" className="w-full border-t border-gray-200 py-3 text-sm font-semibold text-brand-700 hover:bg-brand-50 print:hidden" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Show fewer vehicles' : `Show all ${fleet.length} vehicles`}
          </button>
        )}
      </section>
      <section className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-2 p-5">
          <h2 className={`flex items-center gap-2 ${heading}`}><SteeringWheel className="text-brand-600" size={24} weight="duotone" aria-hidden />Instructor pay</h2>
          <span className="font-semibold text-gray-700">{formatPaise(staff.reduce((sum, row) => sum + row.payPaise, 0))}</span>
        </div>
        <div className="overflow-x-auto">
          <table className="owner-table" aria-label="Teaching time and instructor pay">
            <thead><tr><th>Instructor</th><th>Time taught</th><th>Pay</th></tr></thead>
            <tbody>
              {staff.map(row => (
                <tr key={row.instructorId}><th scope="row">{row.name}</th><td>{hours(row.minutes)}</td><td>{formatPaise(row.payPaise)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        {!staff.length && <p className="p-5 text-gray-600">No completed lessons in this period.</p>}
      </section>
    </div>
  )
}

function Report({ report }: { report: OwnerReport }) {
  const { income, collected, firstTryPassRate, enquiryConversion } = report
  return (
    <div className="grid animate-rise gap-5">
      <dl className={`${panel} grid divide-y divide-gray-200 sm:grid-cols-3 sm:divide-x sm:divide-y-0`}>
        <Metric icon={Receipt} label="Income billed" amount={Object.values(income.bySource).reduce((sum, amount) => sum + amount, 0)} note="School fees before GST" tone="bg-brand-50 text-brand-700" />
        <Metric icon={Wallet} label="Payments collected" amount={collected.cash + collected.card + collected.upi} note="All payment methods" tone="bg-emerald-50 text-emerald-700" />
        <Metric icon={ClockCountdown} label="Still owed" amount={report.outstandingPaise} note="Across all billing periods" tone="bg-orange-50 text-orange-700" />
      </dl>
      <div className="grid gap-5 @3xl:grid-cols-[1.1fr_1fr]">
        <Income income={income} />
        <Collections collected={collected} />
      </div>
      <section className={`${panel} grid divide-y divide-gray-200 sm:grid-cols-2 sm:divide-x sm:divide-y-0`}>
        <Outcome name="First-try pass rate" rate={firstTryPassRate.rate} detail={`${firstTryPassRate.passed} of ${firstTryPassRate.attempts} first ${firstTryPassRate.attempts === 1 ? 'attempt' : 'attempts'} passed`} />
        <Outcome name="Enquiry conversion" rate={enquiryConversion.rate} detail={`${enquiryConversion.enrolled} of ${enquiryConversion.enquiries} ${enquiryConversion.enquiries === 1 ? 'enquiry' : 'enquiries'} led to enrolment`} />
      </section>
      <Operations vehicles={report.vehicles} instructorPay={report.instructorPay} />
    </div>
  )
}

export default function DashboardPage() {
  const [period, setPeriod] = useState<Period>('month')
  const [downloading, setDownloading] = useState(false)
  const { data, loading, error, reload } = useLoad(() => ownerReport(period), [period])
  const toast = useToast()
  const report = !loading && !error && data?.period === period ? data : null

  async function saveCsv() {
    if (!report || downloading) return
    setDownloading(true)
    try {
      await downloadReport(report)
    } catch (cause) {
      toast.error(errorMessage(cause, 'Could not download the report. Please try again.'))
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div className="owner-report @container min-w-0 tabular-nums">
      <div className="mb-4 hidden items-center justify-between print:flex"><Logo />{isDemoSession() && <strong>Sample data</strong>}</div>
      <PageHeader title="Dashboard" actions={
        <>
          <Button variant="secondary" className="print:hidden" disabled={!report} onClick={() => window.print()}><Printer size={18} aria-hidden />Print</Button>
          <Button className="print:hidden" disabled={!report} loading={downloading} onClick={saveCsv}><DownloadSimple size={18} weight="bold" aria-hidden />Download CSV</Button>
        </>
      } />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Report period" className="flex rounded-xl bg-gray-200/80 p-1 print:hidden">
          {(Object.keys(periods) as Period[]).map(value => <button key={value} type="button" className={control} aria-pressed={period === value} onClick={() => setPeriod(value)}>{periods[value]}</button>)}
        </div>
        {report && (
          <p className="flex items-center gap-2 text-sm font-medium text-gray-600" aria-live="polite">
            <CalendarBlank className="size-4.5" aria-hidden />
            {report.from !== report.to && formatPlainDate(report.from) + ' – '}{formatPlainDate(report.to)} · {formatTime(report.generatedAt)} IST
          </p>
        )}
      </div>
      {error ? (
        <Alert tone="danger" title="Could not load the report">
          <p>{error}</p><Button variant="secondary" size="sm" className="mt-3" onClick={reload}>Try again</Button>
        </Alert>
      ) : report ? <Report report={report} /> : (
        <div role="status" aria-label="Loading report" className="grid gap-5">
          <Skeleton className="h-32 rounded-2xl" /><Skeleton className="h-72 rounded-2xl" />
        </div>
      )}
    </div>
  )
}
