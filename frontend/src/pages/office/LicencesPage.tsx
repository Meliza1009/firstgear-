import { CalendarBlank, CarProfile, Exam, IdentificationCard, Moped, WarningCircle } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { listTracker, type LicenceTracker } from '../../api/licensing'
import { Alert, Badge, Button, Empty, PageHeader, Skeleton, useToast, type Tone } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { formatDayTime, formatPlainDate, schoolNow } from '../../lib/format'
import LicenceActions, { type LicenceAction } from './LicenceActions'
import LicenceReadiness from './LicenceReadiness'

const filters = {
  'All learners': () => true,
  'Eligible for test': (row: LicenceTracker) => row.stage === 'Eligible for test',
  'Expiring soon': (row: LicenceTracker) => row.flags.includes('LICENCE_EXPIRING'),
  'Test booked': (row: LicenceTracker) => row.test?.outcome === 'scheduled',
  'Needs a new date': (row: LicenceTracker) => row.test?.outcome === 'failed' || !!row.test?.needsReschedule,
}
type Filter = keyof typeof filters
const columns = '@2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_10rem] @5xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_15rem]'

function status(row: LicenceTracker): { label: string; tone: Tone } {
  if (row.test?.needsReschedule) return { label: 'Needs a new date', tone: 'danger' }
  if (row.test?.outcome === 'passed') return { label: 'Passed', tone: 'success' }
  if (row.test?.outcome === 'failed') return { label: 'Failed · Retest needed', tone: 'warning' }
  if (row.test) return Date.parse(row.test.startsAt) <= schoolNow().getTime()
    ? { label: 'Result pending', tone: 'warning' } : { label: 'Test booked', tone: 'info' }
  if (row.llTestOn && !row.issuedOn) return { label: 'Theory test booked', tone: 'info' }
  return { label: row.stage, tone: row.stage === 'Eligible for test' ? 'success' : row.stage === 'Licence expired' ? 'danger' : 'neutral' }
}

function TrackerRow({ row, open }: { row: LicenceTracker; open: (action: LicenceAction) => void }) {
  const VehicleIcon = row.vehicleType === 'car' ? CarProfile : Moped
  const badge = status(row)
  const scheduled = row.test?.outcome === 'scheduled'
  const expired = row.daysToExpiry !== null && row.daysToExpiry < 0
  const recordable = scheduled && !row.test?.needsReschedule && Date.parse(row.test!.startsAt) <= schoolNow().getTime()
  return (
    <li className={`grid gap-x-4 gap-y-4 px-4 py-5 text-[15px] wrap-anywhere sm:px-5 @2xl:items-center ${columns}`}>
      <div>
        <Link to={`/office/learners/${row.learnerId}`} className="text-base font-semibold text-gray-950 hover:text-brand-700 hover:underline">{row.learnerName}</Link>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-gray-600">
          {row.learnerCode} <VehicleIcon aria-hidden className="size-5 text-brand-600" weight="duotone" />
          {row.vehicleType === 'car' ? 'Car' : 'Scooter'}
        </p>
      </div>
      <div className="space-y-1.5">
        <Badge tone={badge.tone}>{badge.label}</Badge>
        {row.test ? (
          <p className="text-sm text-gray-700">Attempt {row.test.attemptNo} · {formatDayTime(row.test.startsAt)}</p>
        ) : row.earliestTestOn ? (
          <p className="text-sm text-gray-700">Eligible from {formatPlainDate(row.earliestTestOn)}</p>
        ) : (
          <p className="text-sm text-gray-700">{row.documents.length} of 3 documents {row.llTestOn && `· ${formatPlainDate(row.llTestOn)}`}</p>
        )}
      </div>
      <div>
        {row.issuedOn && row.expiresOn ? (
          <>
            <p className="font-semibold">{row.licenceNumber || 'Licence on file'}</p>
            <p className="mt-1 text-sm text-gray-600">Issued {formatPlainDate(row.issuedOn)}</p>
            <p className={`text-sm ${expired ? 'text-red-700' : 'text-gray-600'}`}>{expired ? 'Expired' : 'Expires'} {formatPlainDate(row.expiresOn)}</p>
            {filters['Expiring soon'](row) && (
              <p className="mt-1 flex items-center gap-1 text-sm font-semibold text-amber-800">
                <WarningCircle weight="fill" aria-hidden />{row.daysToExpiry === 0 ? 'Expires today' :  `${row.daysToExpiry} ${row.daysToExpiry === 1 ? 'day' : 'days'} left`}
              </p>
            )}
          </>
        ) : <p className="text-gray-600">Awaiting licence</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2 @2xl:justify-end">
        {row.test?.outcome === 'passed' ? (
          <span className="font-medium text-emerald-800">Completed</span>
        ) : (
          <>
            {recordable && <Button size="sm" onClick={() => open('outcome')}>Record result</Button>}
            {(!row.issuedOn || expired) && <Button size="sm" onClick={() => open('issue')}>Add licence</Button>}
            {!row.issuedOn && <Button size="sm" variant="secondary" onClick={() => open('theory')}>{row.llTestOn ? 'Edit theory date' : 'Set theory date'}</Button>}
            {row.issuedOn && !expired && (
              <Button size="sm" variant="secondary" onClick={() => open('book')}>{scheduled ? 'Move test' : 'Book test'}</Button>
            )}
            {scheduled && <Button size="sm" variant="ghost" className="text-red-700!" onClick={() => open('cancel')}>Call off test</Button>}
          </>
        )}
      </div>
    </li>
  )
}

function Tracker() {
  const { data, error, loading, reload } = useLoad(listTracker, [])
  const [filter, setFilter] = useState<Filter>('All learners')
  const [dialog, setDialog] = useState<{ action: LicenceAction; row: LicenceTracker } | null>(null)
  const [params, setParams] = useSearchParams()
  const learnerId = params.get('learnerId')
  const toast = useToast()
  if (error) return <Alert title="Couldn’t load licences" tone="danger">{error}<Button className="ml-2" size="sm" variant="secondary" onClick={reload}>Try again</Button></Alert>
  if (loading || !data) return <Skeleton className="h-72 rounded-2xl" />
  const rows = learnerId ? data.filter(row => row.learnerId === Number(learnerId)) : data.filter(filters[filter])

  return (
    <section className="@container space-y-4" aria-label="Licence tracker">
      {learnerId ? (
        <Button variant="secondary" size="sm" onClick={() => setParams({})}>Show all learners</Button>
      ) : (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter licences">
          {(Object.keys(filters) as Filter[]).map(key => (
            <button key={key} type="button" aria-pressed={key === filter} onClick={() => setFilter(key)}
              className="flex min-h-10 items-center gap-2 rounded-lg bg-white px-3 text-sm font-semibold text-gray-700 ring-1 ring-gray-200 transition hover:bg-brand-50 aria-pressed:bg-brand-600 aria-pressed:text-white">
              {key} <span className="tabular-nums opacity-90">{data.filter(filters[key]).length}</span>
            </button>
          ))}
        </div>
      )}
      {rows.length ? (
        <div className="rounded-2xl bg-white shadow-surface ring-1 ring-gray-200">
          <div className={`hidden gap-4 rounded-t-2xl border-b border-gray-200 bg-gray-50 px-5 py-3.5 text-sm font-semibold text-gray-600 @2xl:grid ${columns}`} aria-hidden>
            <span>Learner</span><span>Stage</span><span>Learner’s licence</span><span className="text-right">Actions</span>
          </div>
          <ul className="divide-y divide-gray-200">
            {rows.map(row => <TrackerRow key={row.learnerId} row={row} open={action => setDialog({ action, row })} />)}
          </ul>
        </div>
      ) : (
        <Empty title="No matching licences" icon={IdentificationCard}>
          {learnerId || !data.length ? 'Learners appear here when they join a course that requires a licence.' : 'Choose a different stage to see other learners.'}
        </Empty>
      )}
      {dialog && <LicenceActions {...dialog} onClose={() => setDialog(null)} onSaved={message => {
        setDialog(null)
        toast.success(message)
        reload()
      }} />}
    </section>
  )
}

export default function LicencesPage() {
  const [theory, setTheory] = useState(false)
  return (
    <>
      <PageHeader title="Licences" actions={
        <Button variant="secondary" onClick={() => setTheory(!theory)}>
          {theory ? <><CalendarBlank size={20} aria-hidden /> Licence tracker</> : <><Exam size={20} aria-hidden /> Theory readiness</>}
        </Button>
      } />
      {theory ? <LicenceReadiness /> : <Tracker />}
    </>
  )
}
