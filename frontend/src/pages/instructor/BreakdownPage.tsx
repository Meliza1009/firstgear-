import { CalendarBlank, CarProfile, CheckCircle, Warning } from '@phosphor-icons/react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { errorCode, errorMessage } from '../../api/client'
import { listVehicles, reportBreakdown, type Vehicle } from '../../api/fleet'
import { listLessons } from '../../api/lessons'
import { useAuth } from '../../auth/context'
import { Alert, Button, buttonClass, Card, Empty, PageHeader, SelectField, Skeleton, TextAreaField } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { puneDate, schoolNow } from '../../lib/format'
import { applyServerErrors } from '../../lib/forms'

const status = { available: '', garage: 'In garage', breakdown: 'Breakdown reported', inactive: 'Inactive' }

interface ReportFields {
  vehicleId: string
  note: string
}

function ReportForm({ vehicles, currentId, scheduleFailed }: { vehicles: Vehicle[]; currentId?: number; scheduleFailed: boolean }) {
  const [result, setResult] = useState<{ label: string; moved: number; waiting: number } | null>(null)
  const [error, setError] = useState('')
  const current = vehicles.find(vehicle => vehicle.id === currentId)
  const { register, handleSubmit, watch, setError: setFieldError, formState: { errors, isSubmitting } } = useForm<ReportFields>({
    defaultValues: { vehicleId: current?.status === 'available' ? String(current.id) : '', note: '' },
  })
  const selected = watch('vehicleId')

  async function submit({ vehicleId, note }: ReportFields) {
    const vehicle = vehicles.find(item => item.id === Number(vehicleId))
    if (!vehicle || vehicle.status !== 'available') {
      setFieldError('vehicleId', { message: 'Choose an available vehicle.' })
      return
    }
    setError('')
    try {
      const report = await reportBreakdown(vehicle.id, { note: note.trim() || undefined })
      setResult({ label: vehicle.label, moved: report.moved.length, waiting: report.needsReschedule.length })
    } catch (cause) {
      if (errorCode(cause) === 'ALREADY_UNAVAILABLE') {
        setFieldError('vehicleId', { message: errorMessage(cause) })
      } else if (!applyServerErrors(cause, setFieldError)) {
        setError(errorMessage(cause))
      }
    }
  }

  if (result) {
    return (
      <Card className="space-y-5">
        <div role="status">
          <CheckCircle size={40} weight="duotone" className="mb-3 text-emerald-700" aria-hidden />
          <h2 className="text-xl font-bold wrap-anywhere text-gray-950">{result.label} is out of service</h2>
          <p className="mt-1 text-gray-600">The office has been notified.</p>
          <dl className="mt-4 divide-y divide-gray-200 rounded-xl bg-gray-50 px-4 text-[15px]">
            <div className="flex justify-between gap-3 py-3"><dt>Bookings moved</dt><dd className="font-bold">{result.moved}</dd></div>
            <div className="flex justify-between gap-3 py-3"><dt>Waiting for a new time</dt><dd className="font-bold">{result.waiting}</dd></div>
          </dl>
        </div>
        <Link to="/instructor" className={`${buttonClass()} w-full`}>
          <CalendarBlank size={20} aria-hidden />
          Back to my day
        </Link>
      </Card>
    )
  }

  const hint = scheduleFailed ? 'Could not load your schedule. Choose the vehicle manually.'
    : current && current.status !== 'available' ? `${current.label} is already unavailable.`
    : current && String(current.id) === selected ? 'Assigned to your current lesson.' : undefined

  return (
    <Card>
      <form className="grid gap-5" noValidate onSubmit={handleSubmit(submit)}>
        {error && <Alert tone="danger">{error}</Alert>}
        <SelectField
          label="Vehicle"
          hint={hint}
          disabled={isSubmitting}
          error={errors.vehicleId?.message}
          {...register('vehicleId', { required: 'Choose the vehicle that broke down.' })}
        >
          <option value="">Select a vehicle</option>
          {vehicles.map(vehicle => (
            <option key={vehicle.id} value={vehicle.id} disabled={vehicle.status !== 'available'}>
              {vehicle.label} · {vehicle.plate}{vehicle.status !== 'available' && ` · ${status[vehicle.status]}`}
            </option>
          ))}
        </SelectField>
        <TextAreaField
          label="Note (optional)"
          placeholder="What happened and where?"
          rows={4}
          disabled={isSubmitting}
          error={errors.note?.message}
          {...register('note')}
        />
        <p className="text-[15px] leading-relaxed text-gray-600">
          Reporting a breakdown takes the vehicle out of service and alerts the office. Upcoming bookings will move to a spare vehicle where possible.
        </p>
        <Button type="submit" size="lg" variant="danger" block loading={isSubmitting}>
          {!isSubmitting && <Warning weight="bold" size={20} aria-hidden />}
          {isSubmitting ? 'Sending report…' : 'Report breakdown'}
        </Button>
      </form>
    </Card>
  )
}

export default function BreakdownPage() {
  const { user } = useAuth()
  const instructorId = user?.instructorId
  const today = puneDate()
  const fleet = useLoad(listVehicles, [])
  const schedule = useLoad(() => instructorId ? listLessons({ instructorId, from: today, to: today }) : Promise.resolve([]), [instructorId, today])
  const now = schoolNow().getTime()
  const current = schedule.data?.find(lesson =>
    lesson.status === 'booked' && !lesson.needsReschedule && Date.parse(lesson.startsAt) <= now && now < Date.parse(lesson.endsAt)
  )

  return (
    <>
      <PageHeader title="Report a breakdown" />
      {fleet.error ? (
        <Alert tone="danger" title="Could not load vehicles">
          <p>{fleet.error}</p>
          <Button variant="secondary" className="mt-3" onClick={fleet.reload}>Try again</Button>
        </Alert>
      ) : fleet.loading || schedule.loading ? (
        <div role="status" aria-label="Loading vehicles"><Skeleton className="h-80 rounded-2xl" /></div>
      ) : !fleet.data?.some(vehicle => vehicle.status === 'available') ? (
        <Empty icon={CarProfile} title="No available vehicles" action={<Button variant="secondary" onClick={fleet.reload}>Refresh vehicles</Button>}>
          Contact the office if the vehicle you need is missing.
        </Empty>
      ) : (
        <ReportForm vehicles={fleet.data} currentId={current?.vehicleId} scheduleFailed={!!schedule.error} />
      )}
    </>
  )
}
