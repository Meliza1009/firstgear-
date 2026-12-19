import { useEffect, useRef } from 'react'
import { useForm } from 'react-hook-form'
import { errorMessage } from '../../api/client'
import * as fleet from '../../api/fleet'

const titles = {
  paper: 'Add paper', file: 'Upload paper', service: 'Add service', fuel: 'Add fuel',
  fine: 'Record fine', assign: 'Assign fine', breakdown: 'Report breakdown',
  garage: 'Schedule garage visit', restore: 'Back in service',
}
export type FleetAction =
  | { kind: Exclude<keyof typeof titles, 'assign' | 'file'> }
  | { kind: 'assign'; fine: fleet.Fine }
  | { kind: 'file'; paperId: number; title: string }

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

const inputStyle = 'mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base font-normal outline-blue-700'
const ist = (local: string) => (local.length === 16 ? local + ':00' : local) + '+05:30'
const paise = (value: string) => Math.round(Number(value) * 100)

export function FleetForm({ vehicle, action, close, saved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const { register, setError, handleSubmit, formState: { errors, isSubmitting } } = useForm<Fields>()
  const { kind } = action
  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])

  function field(name: Exclude<keyof Fields, 'file'>, label: string, type = 'text', optional = false) {
    const price = name === 'costPaise' || name === 'amountPaise'
    return <label className="block text-sm font-medium">
      {label}{optional && <span className="font-normal text-slate-500"> (optional)</span>}
      <input className={inputStyle} type={type} step={price ? '0.01' : undefined}
        aria-invalid={Boolean(errors[name])}
        {...register(name, {
          required: optional ? false : 'Enter a value.',
          validate: value => {
            if (!value) return true
            if (!String(value).trim()) return 'Enter a value.'
            if (price && (!/^\d+(\.\d{1,2})?$/.test(value) || (Number(value) === 0 && kind !== 'service')))
              return 'Enter an amount in rupees with up to two decimal places.'
            if (!price && type === 'number' && !/^[1-9]\d*$/.test(value)) return 'Enter a positive whole number.'
            return true
          },
        })} />
      {errors[name] && <span className="mt-1 block text-sm text-red-700">{errors[name].message}</span>}
    </label>
  }

  const submit = handleSubmit(async values => {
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
          return saved({ message: fine.tracedBy === 'none' ? 'Fine saved. No matching booking.' : 'Fine linked to a booking.', trace })
        }
        case 'assign':
          if (!values.instructorId && !values.learnerId)
            return setError('instructorId', { message: 'Enter an instructor ID or a learner ID.' })
          await fleet.assignFine(action.fine.id, { instructorId: Number(values.instructorId) || undefined,
            learnerId: Number(values.learnerId) || undefined })
          return saved({ message: 'Fine assigned.' })
        case 'breakdown':
          return saved({ message: 'Breakdown reported.', changes: await fleet.reportBreakdown(id, { note }) })
        case 'garage':
          if (values.startsAt >= values.endsAt) return setError('endsAt', { message: 'Choose a later end time.' })
          return saved({ message: 'Garage visit scheduled.', changes: await fleet.reportGarage(id,
            { startsAt: ist(values.startsAt), endsAt: ist(values.endsAt), note }) })
        case 'restore':
          await fleet.restoreVehicle(id)
          return saved({ message: `${vehicle.label} is back in service.` })
      }
    } catch (reason) {
      const details = (reason as { response?: { data?: { details?: unknown } } })?.response?.data?.details
      if (Array.isArray(details)) {
        for (const issue of details) {
          const path = issue.path === 'filename' ? 'file' : issue.path
          if (Object.hasOwn(values, path)) setError(path, { message: issue.message })
        }
      }
      setError('root', { message: errorMessage(reason) })
    }
  })

  return <dialog ref={dialog} aria-labelledby="fleet-action" onCancel={event => {
    event.preventDefault()
    if (!isSubmitting) close()
  }} className="m-auto w-[min(28rem,94vw)] rounded-2xl bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/45">
    <form noValidate onSubmit={submit} className="space-y-4">
      <header>
        <p className="text-sm text-slate-500">{vehicle.label} · {vehicle.plate}</p>
        <h2 id="fleet-action" className="text-xl font-semibold">{titles[kind]}</h2>
      </header>
      {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
      {kind === 'paper' && <>{field('title', 'Paper title')}{field('expiresOn', 'Expiry date', 'date', true)}</>}
      {action.kind === 'file' && <label className="block text-sm">{action.title} · PDF, JPG or PNG up to 2 MB
        <input type="file" className={inputStyle} accept="application/pdf,image/png,image/jpeg"
          {...register('file', { validate: files => !files?.length ? 'Choose a file.'
            : files[0].size > 2097152 ? 'Choose a file up to 2 MB.' : true })} />
        {errors.file && <span className="text-red-700">{errors.file.message}</span>}
      </label>}
      {kind === 'service' && field('serviceDate', 'Service date', 'date')}
      {kind === 'fuel' && field('fuelDate', 'Fuel date', 'date')}
      {kind === 'fine' && field('offenceAt', 'Offence date and time (IST)', 'datetime-local')}
      {(kind === 'fine' || kind === 'service') && field('description', 'Description')}
      {kind === 'fine' && field('amountPaise', 'Fine amount (₹)', 'number')}
      {(kind === 'service' || kind === 'fuel') && field('costPaise', 'Cost (₹)', 'number')}
      {kind === 'service' && field('nextServiceDueOn', 'Next service due', 'date', true)}
      {action.kind === 'assign' && <>
        <p className="text-sm">{action.fine.description} · Fine #{action.fine.id}</p>
        {field('instructorId', 'Instructor ID', 'number', true)}{field('learnerId', 'Learner ID', 'number', true)}
      </>}
      {kind === 'garage' && <>{field('startsAt', 'From (IST)', 'datetime-local')}{field('endsAt', 'Until (IST)', 'datetime-local')}</>}
      {kind === 'breakdown' && <p>Take this vehicle out of service now. Bookings will move to a free vehicle where possible.</p>}
      {kind === 'restore' && <p>End this breakdown and make the vehicle available for future bookings.</p>}
      {['garage', 'fuel', 'breakdown'].includes(kind) && field('note', 'Note', 'text', true)}
      <footer className="flex justify-end gap-3 pt-2">
        <button type="button" disabled={isSubmitting} onClick={close} className="rounded-lg px-4 py-2 text-sm hover:bg-slate-100">Cancel</button>
        <button type="submit" disabled={isSubmitting}
          className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${kind === 'breakdown' ? 'bg-red-700' : 'bg-blue-700'}`}>
          {isSubmitting ? 'Saving…' : titles[kind]}
        </button>
      </footer>
    </form>
  </dialog>
}
