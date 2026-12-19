import { Exam } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { theoryReadiness } from '../../api/licensing'
import { Alert, Badge, Button, Empty, Skeleton, TextField } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { addDays, formatPlainDate, puneDate } from '../../lib/format'

const STATUS = {
  ready: { label: 'Ready', tone: 'success' },
  not_ready: { label: 'Needs practice', tone: 'warning' },
  not_assessed: { label: 'Not assessed', tone: 'neutral' },
} as const

function Results({ from, to }: { from: string; to: string }) {
  const { data, error, loading, reload } = useLoad(() => theoryReadiness(from, to), [from, to])
  if (error) {
    return (
      <Alert tone="danger" title="Could not load practice results">
        <p>{error}</p>
        <Button size="sm" variant="secondary" className="mt-3" onClick={reload}>Try again</Button>
      </Alert>
    )
  }
  if (loading || !data) return <Skeleton className="h-32 rounded-2xl" />
  if (!data.length) {
    return (
      <Empty icon={Exam} title="No theory tests scheduled">
        Choose another date range or set a learner’s theory test date in the licence tracker.
      </Empty>
    )
  }

  return (
    <ul className="divide-y divide-gray-200 rounded-2xl bg-white shadow-surface ring-1 ring-gray-200">
      {data.map(({ learner, llTestOn, attempts, latestPercent, status }) => (
        <li key={`${learner.id}-${llTestOn}`} className="grid grid-cols-[1fr_auto] items-center gap-3 p-4 sm:grid-cols-[1.4fr_1fr_1fr_8rem] sm:gap-5 sm:px-6">
          <Link to={`/office/learners/${learner.id}`} className="min-w-0 rounded-lg py-1 font-semibold wrap-anywhere text-gray-950 hover:text-brand-700 hover:underline">
            {learner.fullName}
            <span className="block text-sm font-normal text-gray-600">{learner.learnerCode}</span>
          </Link>
          <div>
            <p className="text-sm text-gray-600">Test date</p>
            <time className="font-medium tabular-nums" dateTime={llTestOn}>{formatPlainDate(llTestOn)}</time>
          </div>
          <div>
            <p className="text-sm text-gray-600">Latest score</p>
            <p className="font-semibold tabular-nums">
              {latestPercent !== null && <span className="mr-2">{Number(latestPercent.toFixed(1))}%</span>}
              <span className="text-sm font-medium text-gray-600">{attempts} {attempts === 1 ? 'attempt' : 'attempts'}</span>
            </p>
          </div>
          <div className="sm:justify-self-end">
            <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge>
          </div>
        </li>
      ))}
    </ul>
  )
}

export default function LicenceReadiness() {
  const [from, setFrom] = useState(() => puneDate())
  const [to, setTo] = useState(() => addDays(puneDate(), 6))
  const invalidRange = from && to && from > to
  return (
    <section aria-label="Theory test readiness" className="space-y-5">
      <div className="flex flex-wrap justify-between gap-4">
        <div className="max-w-sm">
          <h2 className="text-xl font-semibold text-gray-950">Learner’s licence tests</h2>
          <p className="mt-1 text-[15px] text-gray-600">Readiness is based on each learner’s most recent practice test.</p>
        </div>
        <div className="grid w-full gap-3 min-[400px]:grid-cols-2 sm:w-auto">
          <TextField type="date" label="From" value={from} onChange={event => setFrom(event.target.value)} error={!from ? 'Choose a start date.' : undefined} />
          <TextField type="date" label="To" value={to} min={from} onChange={event => setTo(event.target.value)} error={!to ? 'Choose an end date.' : invalidRange ? 'End date precedes start date.' : undefined} />
        </div>
      </div>
      <div aria-live="polite">
        {from && to && !invalidRange && <Results key={`${from}-${to}`} from={from} to={to} />}
      </div>
    </section>
  )
}
