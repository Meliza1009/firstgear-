import { useState } from 'react'
import { useForm, type UseFormReturn } from 'react-hook-form'
import { errorMessage } from '../../api/client'
import * as fleet from '../../api/fleet'
import { searchLearners } from '../../api/learners'
import { listInstructors } from '../../api/shifts'
import { Alert, Button, Modal, SelectField, TextAreaField, TextField } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { formatDayTime, formatPaise, puneDate } from '../../lib/format'
import { applyServerErrors } from '../../lib/forms'

const titles = {
  paper: 'Add paper', file: 'Upload paper', service: 'Add service', fuel: 'Add fuel',
  fine: 'Record fine', assign: 'Assign fine', breakdown: 'Report breakdown',
  garage: 'Schedule garage visit', restore: 'Back in service', cancelGarage: 'Cancel garage visit',
}

export type FleetAction =
  | { kind: Exclude<keyof typeof titles, 'assign' | 'file' | 'cancelGarage'> }
  | { kind: 'assign'; fine: fleet.Fine }
  | { kind: 'file'; paperId: number; title: string }
  | { kind: 'cancelGarage'; blockId: number }

type Fields = {
  title: string; expiresOn: string; serviceDate: string; description: string; costPaise: string
  nextServiceDueOn: string; fuelDate: string; note: string; startsAt: string; endsAt: string
  offenceAt: string; amountPaise: string; learnerId: string; instructorId: string; file: FileList
}

export type Saved = {
  message: string
  changes?: fleet.Recovery
  trace?: Awaited<ReturnType<typeof fleet.recordFine>>['trace']
}

type Props = {
  vehicle: fleet.VehicleDetail
  action: FleetAction
  close: () => void
  saved: (result: Saved) => void
}

const ist = (local: string) => (local.length === 16 ? local + ':00' : local) + '+05:30'
const paise = (value: string) => Math.round(Number(value) * 100)
const fileTypes = ['application/pdf', 'image/jpeg', 'image/png']

function AssignmentFields({ fine, form }: { fine: fleet.Fine; form: UseFormReturn<Fields> }) {
  const { register, setValue, formState: { errors } } = form
  const [query, setQuery] = useState('')
  const term = query.trim()
  const instructors = useLoad(() => listInstructors(), [])
  const learners = useLoad(() => term.length >= 2 ? searchLearners(term) : Promise.resolve([]), [term])
  return (
    <>
      <div className="rounded-xl bg-gray-100 p-4 text-sm text-gray-700">
        <strong className="block text-base text-gray-950">{fine.description} · {formatPaise(fine.amountPaise)}</strong>
        <p className="mt-1">{formatDayTime(fine.offenceAt)} IST · Fine #{fine.id}</p>
        {fine.traceBasis === 'between_lessons' && (
          <p className="mt-2">The timetable suggests {fine.instructorName} had the vehicle between lessons. Confirm who was driving before assigning the fine.</p>
        )}
      </div>
      {instructors.error && <Alert tone="danger">{instructors.error}</Alert>}
      <SelectField label="Instructor" error={errors.instructorId?.message} {...register('instructorId')}>
        <option value="">{fine.instructorName ? `Keep ${fine.instructorName}` : 'Leave unassigned'}</option>
        {instructors.data?.map(({ id, fullName }) => <option key={id} value={id}>{fullName}</option>)}
      </SelectField>
      <TextField label="Find a learner" type="search" placeholder="Name, phone or learner code"
        hint={fine.learnerName ? `Current learner: ${fine.learnerName}` : 'Enter at least two characters.'}
        value={query} onChange={event => { setQuery(event.target.value); setValue('learnerId', '') }} />
      {learners.error && <Alert tone="danger">{learners.error}</Alert>}
      {term.length >= 2 && !learners.error && (
        <SelectField label="Learner" error={errors.learnerId?.message} disabled={learners.loading || !learners.data?.length} {...register('learnerId')}>
          <option value="">{learners.loading ? 'Searching…' : learners.data?.length ? 'Leave unchanged' : 'No matching learners'}</option>
          {!learners.loading && learners.data?.map(person => (
            <option key={person.id} value={person.id}>{person.fullName} · {person.learnerCode}</option>
          ))}
        </SelectField>
      )}
    </>
  )
}

export function FleetForm({ vehicle, action, close, saved }: Props) {
  const form = useForm<Fields>({ defaultValues: { serviceDate: puneDate(), fuelDate: puneDate() } })
  const { register, setError, handleSubmit, formState: { errors, isSubmitting } } = form
  const { kind } = action
  const visit = action.kind === 'cancelGarage' && vehicle.breakdowns.find(b => b.id === action.blockId)
  const danger = kind === 'breakdown' || kind === 'cancelGarage'

  function field(name: Exclude<keyof Fields, 'file'>, label: string, type = 'text', optional = false) {
    const price = name === 'costPaise' || name === 'amountPaise'
    return (
      <TextField
        label={optional ? `${label} (optional)` : label}
        type={type}
        error={errors[name]?.message}
        step={price ? '0.01' : undefined}
        inputMode={price ? 'decimal' : undefined}
        {...register(name, {
          required: optional ? false : `Enter the ${label.toLowerCase()}.`,
          validate: value => {
            if (!value) return true
            if (!value.trim()) return 'Enter a value.'
            if (price && (!/^\d+(\.\d{1,2})?$/.test(value) || paise(value) > 2147483647 || (paise(value) === 0 && kind !== 'service')))
              return 'Enter a valid amount in rupees with up to two decimal places.'
            return true
          },
        })}
      />
    )
  }

  const submit = handleSubmit(async values => {
    if (isSubmitting) return
    const { id } = vehicle
    const note = values.note?.trim()
    try {
      switch (action.kind) {
        case 'paper':
          await fleet.addPaper(id, { title: values.title, expiresOn: values.expiresOn || undefined })
          return saved({ message: 'Paper added. You can now upload its file.' })
        case 'file':
          await fleet.uploadPaper(action.paperId, values.file[0])
          return saved({ message: 'Paper uploaded.' })
        case 'service':
          await fleet.addService(id, { serviceDate: values.serviceDate, description: values.description,
            costPaise: paise(values.costPaise), nextServiceDueOn: values.nextServiceDueOn || undefined })
          return saved({ message: 'Service recorded.' })
        case 'fuel':
          await fleet.addFuel(id, { fuelDate: values.fuelDate, costPaise: paise(values.costPaise), note })
          return saved({ message: 'Fuel recorded.' })
        case 'fine': {
          const { fine, trace } = await fleet.recordFine({ vehicleId: id, offenceAt: ist(values.offenceAt),
            amountPaise: paise(values.amountPaise), description: values.description })
          const message = fine.traceBasis === 'between_lessons'
            ? 'Fine saved between lessons. Check the suggested instructor and reassign if needed.'
            : fine.tracedBy === 'none' ? 'Fine saved. No matching booking.' : 'Fine linked to a booking.'
          return saved({ message, trace })
        }
        case 'assign':
          if (!values.instructorId && !values.learnerId)
            return setError('root', { message: 'Choose an instructor or a learner to assign this fine.' })
          await fleet.assignFine(action.fine.id, { instructorId: Number(values.instructorId) || undefined,
            learnerId: Number(values.learnerId) || undefined })
          return saved({ message: 'Fine assigned.' })
        case 'breakdown':
          return saved({ message: 'Breakdown reported.', changes: await fleet.reportBreakdown(id, { note }) })
        case 'garage':
          if (values.startsAt >= values.endsAt) return setError('endsAt', { message: 'Choose a later end time.' })
          return saved({ message: 'Garage visit scheduled.', changes: await fleet.reportGarage(id,
            { startsAt: ist(values.startsAt), endsAt: ist(values.endsAt), note }) })
        case 'cancelGarage':
          await fleet.cancelGarage(action.blockId)
          return saved({ message: 'Garage visit cancelled.' })
        case 'restore':
          await fleet.restoreVehicle(id)
          return saved({ message: `${vehicle.label} is back in service.` })
      }
    } catch (reason) {
      if (!applyServerErrors(reason, setError, path => path === 'filename' ? 'file' : path))
        setError('root', { message: errorMessage(reason) })
    }
  })

  return (
    <Modal open title={titles[kind]} onClose={close} footer={
      <>
        <Button variant="secondary" disabled={isSubmitting} onClick={close}>{visit ? 'Keep visit' : 'Cancel'}</Button>
        <Button type="submit" form="fleet-action" variant={danger ? 'danger' : 'primary'} loading={isSubmitting}>
          {isSubmitting ? 'Saving…' : titles[kind]}
        </Button>
      </>
    }>
      <form id="fleet-action" noValidate onSubmit={submit} className="space-y-4 wrap-anywhere">
        <p className="text-[15px] font-medium text-gray-600">{vehicle.label} · {vehicle.plate}</p>
        {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}
        {kind === 'paper' && <>{field('title', 'Paper title')}{field('expiresOn', 'Expiry date', 'date', true)}</>}
        {action.kind === 'file' && (
          <TextField type="file" label={action.title} hint="PDF, JPEG or PNG up to 2 MB." accept={fileTypes.join(',')}
            error={errors.file?.message} className="[&_input]:pt-2.5 [&_input]:file:mr-2 [&_input]:file:font-medium [&_input]:file:text-brand-700"
            {...register('file', { validate: files => {
              const file = files?.[0]
              if (!file?.size) return 'Choose a non-empty file.'
              if (!fileTypes.includes(file.type)) return 'Choose a PDF, JPEG or PNG.'
              return file.size <= 2097152 || 'Choose a file up to 2 MB.'
            } })} />
        )}
        {kind === 'service' && field('serviceDate', 'Service date', 'date')}
        {kind === 'fuel' && field('fuelDate', 'Fuel date', 'date')}
        {kind === 'fine' && (
          <>
            <p className="text-sm text-gray-600">The timetable links the fine to a lesson or test. Between lessons, it suggests the instructor most likely to have had the vehicle.</p>
            {field('offenceAt', 'Offence date and time (IST)', 'datetime-local')}
          </>
        )}
        {(kind === 'fine' || kind === 'service') && field('description', 'Description')}
        {kind === 'fine' && field('amountPaise', 'Fine amount (₹)', 'number')}
        {(kind === 'service' || kind === 'fuel') && field('costPaise', 'Cost (₹)', 'number')}
        {kind === 'service' && field('nextServiceDueOn', 'Next service due', 'date', true)}
        {action.kind === 'assign' && <AssignmentFields fine={action.fine} form={form} />}
        {kind === 'garage' && (
          <>
            {field('startsAt', 'From (IST)', 'datetime-local')}
            {field('endsAt', 'Until (IST)', 'datetime-local')}
          </>
        )}
        {visit && (
          <Alert tone="warning" title={`${formatDayTime(visit.startsAt)} IST`}>
            Cancel this visit? Bookings already moved to other vehicles will stay with those vehicles.
          </Alert>
        )}
        {kind === 'breakdown' && <Alert tone="warning">Take this vehicle out of service now. Bookings will move to a free vehicle where possible.</Alert>}
        {kind === 'restore' && <Alert>End this breakdown and make the vehicle available for future bookings.</Alert>}
        {['garage', 'fuel', 'breakdown'].includes(kind) && (
          <TextAreaField label="Note (optional)" error={errors.note?.message} {...register('note')} />
        )}
      </form>
    </Modal>
  )
}
