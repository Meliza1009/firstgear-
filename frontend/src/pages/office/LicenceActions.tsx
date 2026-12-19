import { CarProfile, CheckCircle, XCircle } from '@phosphor-icons/react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { apiError, errorMessage } from '../../api/client'
import { getLearner } from '../../api/learners'
import {
  addLicence, cancelTest, listTestCars, recordOutcome, saveTest, setTheoryDate,
  type LicenceTracker, type TestCar,
} from '../../api/licensing'
import { Alert, Badge, Button, ChoiceField, Modal, Sheet, Skeleton, TextField } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { addDays, formatDayTime, formatPaise, formatPlainDate, puneDate } from '../../lib/format'
import { applyServerErrors } from '../../lib/forms'

export type LicenceAction = 'book' | 'issue' | 'theory' | 'outcome' | 'cancel'

interface Props {
  row: LicenceTracker
  onClose: () => void
  onSaved: (confirmation: string) => void
}

interface BookingForm {
  date: string
  time: string
}

function TestBooking({ row, onClose, onSaved }: Props) {
  const current = row.test?.outcome === 'scheduled' ? row.test : null
  const title = current ? 'Move test' : 'Book test'
  const first = row.earliestTestOn!
  const last = row.expiresOn!
  const tomorrow = addDays(puneDate(), 1)
  const nextDate = first >= tomorrow ? first : tomorrow > last ? last : tomorrow
  const { register, watch, setError, handleSubmit, formState: { errors, isSubmitting } } = useForm<BookingForm>({
    defaultValues: {
      date: current && puneDate(current.startsAt) >= puneDate() ? puneDate(current.startsAt) : nextDate,
      time: current ? current.startsAt.slice(11, 16) : '10:00',
    },
  })
  const [date, time] = watch(['date', 'time'])
  const invalid = date && date < first ? `Earliest test date is ${formatPlainDate(first)}.`
    : date && date > last ? `The licence expires on ${formatPlainDate(last)}.` : ''
  const startsAt = date && time && !invalid ? `${date}T${time}:00+05:30` : ''
  const [selected, setSelected] = useState<number | null>(null)
  const [replacement, setReplacement] = useState<TestCar[] | null>(null)
  const [error, setFormError] = useState('')
  const account = useLoad(() => getLearner(row.learnerId), [row.learnerId])
  const ranking = useLoad(async () => ({
    startsAt,
    cars: startsAt ? await listTestCars(row, startsAt) : [],
  }), [row.enrolmentId, startsAt])
  // A previous ranking is not valid for the new time, even while it is still visible.
  const cars = replacement ?? (ranking.data?.startsAt === startsAt ? ranking.data.cars : null)
  const choice = selected ?? (cars?.[0]?.free ? cars[0].vehicleId : undefined)
  const vehicleReady = cars && (cars.length ? cars.some(car => car.free && car.vehicleId === choice) : !replacement)
  const ready = startsAt && !ranking.loading && !ranking.error && vehicleReady

  function resetCars() {
    setSelected(null)
    setReplacement(null)
    setFormError('')
  }

  async function submit() {
    if (!ready) return
    setFormError('')
    try {
      const balance = await saveTest(row, { startsAt, vehicleId: choice })
      const due = balance === undefined || balance === account.data?.balancePaise ? '' : ` · Balance ${formatPaise(balance)}`
      onSaved(`Test ${current ? 'moved' : 'booked'} for ${formatDayTime(startsAt)}${due}`)
    } catch (cause) {
      const body = apiError(cause)
      const details = body?.details as { alternatives?: TestCar[]; earliestTestOn?: string; expiresOn?: string } | undefined
      if (body?.code === 'VEHICLE_UNAVAILABLE') {
        setSelected(null)
        setReplacement(details?.alternatives ?? [])
      }
      if (body?.code === 'TEST_TOO_EARLY' && details?.earliestTestOn) {
        setError('date', { message: `Earliest test date is ${formatPlainDate(details.earliestTestOn)}.` })
      } else if (body?.code === 'LICENCE_EXPIRED' && details?.expiresOn) {
        setError('date', { message: `The licence expired on ${formatPlainDate(details.expiresOn)}.` })
      } else if (!applyServerErrors(cause, setError, () => 'time')) setFormError(errorMessage(cause))
    }
  }

  return (
    <Sheet open title={title} description={`${row.learnerName} · ${row.learnerCode}`} onClose={onClose} footer={
      <>
        <Button variant="secondary" disabled={isSubmitting} onClick={onClose}>Cancel</Button>
        <Button type="submit" form="test-booking" loading={isSubmitting} disabled={!ready || account.loading}>{title}</Button>
      </>
    }>
      <form id="test-booking" noValidate onSubmit={handleSubmit(submit)} className="space-y-5">
        {current && <p className="text-[15px] text-gray-700">Current booking · {formatDayTime(current.startsAt)}</p>}
        {account.loading ? <Skeleton className="h-14 w-full" /> : account.error ? (
          <Alert tone="warning" title="Balance unavailable">
            <Button variant="secondary" size="sm" onClick={account.reload}>Retry balance</Button>
          </Alert>
        ) : account.data && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-50 px-4 py-3">
            <p className="text-sm font-semibold text-brand-950">Unpaid balance</p>
            <p className="text-xl font-bold text-brand-800 tabular-nums">{formatPaise(account.data.balancePaise)}</p>
          </div>
        )}
        <fieldset disabled={isSubmitting} className="space-y-4">
          <legend className="text-lg font-semibold">Test appointment</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Test date" type="date" min={first} max={last} error={invalid || errors.date?.message}
              {...register('date', { required: 'Choose a date', onChange: resetCars })} />
            <TextField label="Time in Pune" type="time" error={errors.time?.message}
              {...register('time', { required: 'Choose a time', onChange: resetCars })} />
          </div>
          <p className="text-sm text-gray-600">Eligible from <strong>{formatPlainDate(first)}</strong> through <strong>{formatPlainDate(last)}</strong>.</p>
        </fieldset>
        {error && <Alert tone="danger">{error}</Alert>}
        {!!startsAt && (
          <fieldset disabled={isSubmitting} className="space-y-2">
            <legend className="mb-2 text-lg font-semibold">Test vehicle</legend>
            {ranking.error ? (
              <Alert tone="danger" title={ranking.error}>
                <Button variant="secondary" size="sm" onClick={ranking.reload}>Try again</Button>
              </Alert>
            ) : ranking.loading || !cars ? <Skeleton className="h-20 w-full" /> : !cars.length ? (
              <Alert tone={replacement ? 'warning' : 'info'}>{replacement ? 'Try another test time.' : 'No school vehicle is listed for this course.'}</Alert>
            ) : (
              <>
                {!cars[0].free && <Alert tone="warning">{cars.some(car => car.free) ? 'The first choice is busy. Choose another car or time.' : 'No cars are free. Choose another time.'}</Alert>}
                {cars.map(car => (
                  <label key={car.vehicleId} className="flex min-h-16 cursor-pointer items-center gap-3 rounded-xl border border-gray-200 p-3 has-checked:border-brand-600 has-checked:bg-brand-50 has-disabled:cursor-not-allowed has-disabled:bg-gray-50">
                    <input type="radio" name="vehicle" checked={car.vehicleId === choice} disabled={!car.free}
                      onChange={() => { setSelected(car.vehicleId); setFormError('') }} className="size-4 accent-brand-600" />
                    <CarProfile className="size-6 shrink-0 text-brand-700" weight="duotone" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold wrap-anywhere">{car.label}</span>
                      <span className="block text-sm text-gray-600">{car.practiceMinutes} min practice</span>
                    </span>
                    <Badge tone={car.free ? 'success' : 'neutral'}>{car.free ? 'Free' : 'Busy'}</Badge>
                  </label>
                ))}
              </>
            )}
          </fieldset>
        )}
      </form>
    </Sheet>
  )
}

interface Details {
  issuedOn: string
  licenceNumber: string
  llTestOn: string
  outcome: 'passed' | 'failed'
}

const LABELS = {
  issue: ['Add licence', 'Save licence'],
  theory: ['Learner’s licence test', 'Save date'],
  cancel: ['Call off test?', 'Call off test'],
  outcome: ['Record result', 'Save result'],
}

export default function LicenceActions({ action, ...props }: Props & { action: LicenceAction }) {
  const { row, onClose, onSaved } = props
  const [error, setFormError] = useState('')
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<Details>({
    defaultValues: { llTestOn: row.llTestOn ?? '', issuedOn: '', licenceNumber: '' },
  })
  if (action === 'book') return <TestBooking {...props} />
  const [title, confirm] = LABELS[action]

  async function submit(values: Details) {
    setFormError('')
    try {
      switch (action) {
        case 'issue':
          await addLicence(row.learnerId, { issuedOn: values.issuedOn, licenceNumber: values.licenceNumber.trim() || undefined, vehicleType: row.vehicleType })
          return onSaved('Learner’s licence recorded')
        case 'theory':
          await setTheoryDate(row.enrolmentId, values.llTestOn)
          return onSaved('Learner’s licence test date saved')
        case 'cancel':
          await cancelTest(row.test!.id)
          return onSaved('Test called off')
        case 'outcome': {
          const { next } = await recordOutcome(row, values.outcome)
          return onSaved(next
            ? `Retest from ${formatPlainDate(next.earliestRetestOn)} · Licence expires ${formatPlainDate(next.licenceExpiresOn)}`
            : 'Pass recorded')
        }
      }
    } catch (cause) {
      if (!applyServerErrors(cause, setError)) setFormError(errorMessage(cause))
    }
  }

  return (
    <Modal open title={title} onClose={onClose} footer={
      <>
        <Button variant="secondary" disabled={isSubmitting} onClick={onClose}>{action === 'cancel' ? 'Keep test' : 'Cancel'}</Button>
        <Button type="submit" form="licence-update" variant={action === 'cancel' ? 'danger' : 'primary'} loading={isSubmitting}>{confirm}</Button>
      </>
    }>
      <form id="licence-update" noValidate onSubmit={handleSubmit(submit)} className="space-y-4">
        <p className="wrap-anywhere text-gray-700">{row.learnerName} · {row.vehicleType === 'car' ? 'Car' : 'Scooter'} · {row.learnerCode}</p>
        {error && <Alert tone="danger">{error}</Alert>}
        {action === 'issue' && (
          <>
            <TextField label="Licence number (optional)" autoComplete="off" error={errors.licenceNumber?.message} {...register('licenceNumber')} />
            <TextField type="date" label="Issue date" max={puneDate()} hint="The earliest driving test is 30 days after issue." error={errors.issuedOn?.message}
              {...register('issuedOn', { required: 'Enter the issue date', validate: date => date <= puneDate() || 'The issue date cannot be in the future.' })} />
          </>
        )}
        {action === 'theory' && <TextField type="date" label="Theory test date" error={errors.llTestOn?.message} {...register('llTestOn', { required: 'Choose a date' })} />}
        {(action === 'cancel' || action === 'outcome') && row.test && (
          <p className="font-semibold">Attempt {row.test.attemptNo} · {formatDayTime(row.test.startsAt)}</p>
        )}
        {action === 'cancel' && <Alert tone="warning">This releases the appointment and any school vehicle reserved for it.</Alert>}
        {action === 'outcome' && (
          <>
            <ChoiceField label="Test result" input={register('outcome', { required: 'Select the result' })} error={errors.outcome?.message}
              choices={[{ value: 'passed', label: 'Passed', icon: CheckCircle }, { value: 'failed', label: 'Failed', icon: XCircle }]} />
            <p className="text-sm text-gray-600">The learner will be notified. This result cannot be changed.</p>
          </>
        )}
      </form>
    </Modal>
  )
}
