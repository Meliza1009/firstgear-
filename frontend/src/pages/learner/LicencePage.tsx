import { CalendarBlank, CarProfile, IdentificationCard, Moped, Star } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { getLicence, type LicenceTracker } from '../../api/licensing'
import { useAuth } from '../../auth/context'
import { Alert, Badge, Button, Card, Empty, PageHeader, Skeleton, buttonClass } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { formatPlainDate, formatTime, puneDate, schoolNow } from '../../lib/format'

function LicenceDetails({ record }: { record: LicenceTracker }) {
  const { vehicleType, licenceNumber, issuedOn, earliestTestOn, expiresOn, daysToExpiry, llTestOn, stage } = record
  const Vehicle = vehicleType === 'car' ? CarProfile : Moped
  const expired = daysToExpiry !== null && daysToExpiry < 0
  const expiring = record.flags.includes('LICENCE_EXPIRING')
  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-surface ring-1 ring-gray-200">
      <div className="flex items-center justify-between gap-4 bg-brand-950 p-5 text-white sm:p-6">
        <div className="min-w-0">
          <h2 className="text-[15px] font-medium tracking-normal text-brand-200">Learner’s licence · {vehicleType === 'car' ? 'Car' : 'Scooter'}</h2>
          <p className="mt-1 text-xl font-bold wrap-anywhere">{licenceNumber || stage}</p>
        </div>
        <Vehicle size={46} weight="duotone" aria-hidden className="shrink-0 text-brand-200" />
      </div>
      <div className="p-5 sm:p-6">
        {issuedOn ? (
          <dl className="space-y-4">
            {[
              ['Issued on', issuedOn],
              ['Earliest driving test', earliestTestOn],
              ['Expires on', expiresOn],
            ].map(([label, date]) => (
              <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <dt className="text-[15px] text-gray-600">{label}</dt>
                <dd className="font-semibold text-gray-950 tabular-nums">{date ? <time dateTime={date}>{formatPlainDate(date)}</time> : 'Pending'}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <div>
            <p className="text-gray-700">{llTestOn ? `Learner’s licence test on ${formatPlainDate(llTestOn)}.` : 'Your licence dates will appear when the office records your licence.'}</p>
            <Link to={llTestOn ? '/learner/practice' : '/learner/documents'} className="mt-2 inline-flex min-h-11 items-center font-semibold text-brand-700 hover:underline">
              {llTestOn ? 'Take a practice test' : 'View documents'}
            </Link>
          </div>
        )}
        {record.test?.outcome !== 'passed' && (expired || expiring) && (
          <Alert tone="warning" className="mt-5" title={expired ? 'Licence expired' : daysToExpiry === 0 ? 'Expires today' : `Expires in ${daysToExpiry} ${daysToExpiry === 1 ? 'day' : 'days'}`}>
            Contact the office to check your next steps.
          </Alert>
        )}
      </div>
    </section>
  )
}

function DrivingTest({ record }: { record: LicenceTracker }) {
  const { test, enrolmentId } = record
  const passed = test?.outcome === 'passed'
  const failed = test?.outcome === 'failed'
  const pending = test && Date.parse(test.endsAt) <= schoolNow().getTime()
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-gray-950">Driving test</h2>
        {test && (
          <Badge tone={passed ? 'success' : failed || test.needsReschedule ? 'warning' : 'info'}>
            {passed ? 'Passed' : failed ? 'Not passed' : test.needsReschedule ? 'Needs a new date' : pending ? 'Result pending' : 'Booked'}
          </Badge>
        )}
      </div>
      {test ? (
        <>
          <div className="mt-4 flex items-center gap-3 border-t border-gray-200 pt-4">
            <CalendarBlank size={25} weight="duotone" className="shrink-0 text-brand-600" aria-hidden />
            <div>
              <p className="text-sm text-gray-600">{test.needsReschedule ? 'Original booking' : `Attempt ${test.attemptNo}`}</p>
              <time dateTime={test.startsAt} className="font-semibold text-gray-950 tabular-nums">
                {formatPlainDate(puneDate(test.startsAt))} · {formatTime(test.startsAt)} IST
              </time>
            </div>
          </div>
          {passed ? (
            <Link className={`${buttonClass()} mt-5 w-full`} to={`/learner/review?enrolmentId=${enrolmentId}`}>
              <Star size={18} weight="fill" aria-hidden /> Review your course
            </Link>
          ) : failed ? (
            <>
              <p className="mt-4 text-[15px] text-gray-600">The office will arrange a new test date. You can book extra lessons in the meantime.</p>
              <Link className={`${buttonClass('secondary')} mt-4 w-full`} to="/learner/lessons?book=1">Book a lesson</Link>
            </>
          ) : test.needsReschedule ? (
            <Alert tone="warning" className="mt-4">The office needs to confirm a new time. Please contact them before travelling.</Alert>
          ) : test.vehicleId && !pending ? (
            <p className="mt-3 text-[15px] text-gray-600">A school vehicle is reserved for your test.</p>
          ) : null}
        </>
      ) : (
        <p className="mt-2 text-[15px] text-gray-600">No driving test booked yet. The office will confirm your date here.</p>
      )}
    </Card>
  )
}

export default function LicencePage() {
  const learnerId = useAuth().user?.learnerId
  const licence = useLoad(() => learnerId ? getLicence(learnerId) : Promise.resolve(null), [learnerId])
  return (
    <>
      <PageHeader title="Licence dates" />
      {licence.error ? (
        <Alert tone="danger" title="Couldn’t load your licence">
          <p>{licence.error}</p>
          <Button variant="secondary" className="mt-3" onClick={licence.reload}>Try again</Button>
        </Alert>
      ) : licence.loading ? (
        <Skeleton className="h-64 rounded-2xl" />
      ) : !licence.data ? (
        <Empty icon={IdentificationCard} title="No licence record">Contact the office if your course includes licence tracking.</Empty>
      ) : (
        <div className="animate-rise space-y-4">
          <LicenceDetails record={licence.data} />
          <DrivingTest record={licence.data} />
        </div>
      )}
    </>
  )
}
