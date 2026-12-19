import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeftIcon, PhoneIcon, PlusIcon } from '@phosphor-icons/react'
import { errorMessage } from '../../api/client'
import { getVehicle, vehicleQueue, type Fine, type Recovery, type VehicleDetail } from '../../api/fleet'
import { fleetDate, FleetStatus } from './FleetPage'
import { FleetForm, type FleetAction, type Saved } from './FleetForm'

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const money = (paise: number) => currency.format(paise / 100)
const times = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const time = (date: string) => times.format(new Date(date))
const button = 'rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50'
const link = 'text-sm font-semibold text-blue-700 hover:underline'

function Contacts({ moved, needsReschedule }: Recovery) {
  function list(title: string, contacts: Recovery['moved'] | Recovery['needsReschedule']) {
    return <div>
      <h3 className="font-semibold">{title} ({contacts.length})</h3>
      <ul className="mt-2 divide-y divide-slate-200 text-sm">
        {contacts.map(row => <li className="space-y-1 py-2" key={row.lessonId ? `l${row.lessonId}` : `t${row.drivingTestId}`}>
          <div className="flex flex-wrap justify-between gap-2">
            <strong>{row.learnerName}</strong>
            <a className={`inline-flex items-center gap-1 ${link}`} href={`tel:${row.learnerPhone}`}>
              <PhoneIcon aria-hidden />{row.learnerPhone}
            </a>
          </div>
          <p>{row.lessonId ? 'Lesson' : 'Driving test'} · {time(row.startsAt)} IST</p>
          <p className="text-slate-600">{'reason' in row ? row.reason : `${row.from} → ${row.to}`}</p>
        </li>)}
      </ul>
    </div>
  }
  return <section className="grid gap-6 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-2">
    {list('Needs rescheduling', needsReschedule)}
    {list('Moved', moved)}
  </section>
}

const sections = ['Papers', 'Services', 'Fuel', 'Breakdowns & garage', 'Fines'] as const
type Section = typeof sections[number]
const additions = {
  Papers: { kind: 'paper', label: 'Add paper' }, Services: { kind: 'service', label: 'Add service' },
  Fuel: { kind: 'fuel', label: 'Add fuel' }, Fines: { kind: 'fine', label: 'Record fine' },
} as const

function fineLabel(f: Fine) {
  if (f.tracedBy === 'none') return 'Untraced'
  const source = f.tracedBy === 'staff' ? 'Office assignment' : f.lessonId ? `Lesson #${f.lessonId}` : `Driving test #${f.drivingTestId}`
  return [source, f.instructorName && `Instructor ${f.instructorName}`, f.learnerName && `Learner ${f.learnerName}`]
    .filter(Boolean).join(' · ')
}

function Records({ vehicle, open }: { vehicle: VehicleDetail; open: (action: FleetAction) => void }) {
  const [section, setSection] = useState<Section>('Papers')
  const add = section !== 'Breakdowns & garage' && additions[section]

  function row(id: number, title: string, detail: string, right?: ReactNode) {
    return <li key={id} className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
      <div className="min-w-0 wrap-anywhere"><p className="font-semibold">{title}</p>
        <p className="mt-1 text-slate-600">{detail}</p></div>
      {right}
    </li>
  }

  function entries() {
    switch (section) {
      case 'Papers': return vehicle.papers.map(p => row(p.id, p.title,
        [p.expiresOn ? `Expires ${fleetDate(p.expiresOn)}` : 'No expiry date', p.filename].filter(Boolean).join(' · '),
        <button className={link} onClick={() => open({ kind: 'file', paperId: p.id, title: p.title })}>
          {p.fileId ? 'Replace file' : 'Upload file'}
        </button>))
      case 'Services': return vehicle.services.map(s => row(s.id, s.description, fleetDate(s.serviceDate), money(s.costPaise)))
      case 'Fuel': return vehicle.fuel.map(f => row(f.id, f.note || 'Fuel', fleetDate(f.fuelDate), money(f.costPaise)))
      case 'Breakdowns & garage': return vehicle.breakdowns.map(b => row(b.id,
        [b.kind === 'breakdown' ? 'Breakdown' : 'Garage visit', b.note].filter(Boolean).join(' · '),
        `${time(b.startsAt)} IST – ${b.endsAt ? time(b.endsAt) + ' IST' : 'Ongoing'}`))
      case 'Fines': return vehicle.fines.map(f => row(f.id, f.description,
        `${time(f.offenceAt)} IST · ${fineLabel(f)}`,
        <div className="flex items-center gap-5">{money(f.amountPaise)}
          <button onClick={() => open({ kind: 'assign', fine: f })} className={link}>Assign fine</button>
        </div>))
    }
  }
  const rows = entries()
  return <section className="rounded-xl border border-slate-200 bg-white px-5 shadow-sm">
    <div className="flex flex-wrap gap-x-5 border-b border-slate-200">
      {sections.map(item => <button key={item} aria-pressed={section === item} onClick={() => setSection(item)}
        className={`border-b-2 py-4 text-sm font-semibold ${section === item ? 'border-blue-700 text-blue-700' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
        {item}
      </button>)}
    </div>
    <div className="mt-4 flex items-center justify-between">
      <h2 className="text-lg font-semibold">{section}</h2>
      {add && <button className={`flex items-center gap-1 ${button}`} onClick={() => open({ kind: add.kind })}>
        <PlusIcon aria-hidden />{add.label}
      </button>}
    </div>
    {rows.length ? <ul className="divide-y divide-slate-200">{rows}</ul> :
      <p className="py-7 text-sm text-slate-500">No records yet.</p>}
  </section>
}

function Detail({ id }: { id: number }) {
  const [vehicle, setVehicle] = useState<VehicleDetail>()
  const [queue, setQueue] = useState<Recovery['needsReschedule']>([])
  const [action, setAction] = useState<FleetAction>()
  const [saved, setSaved] = useState<Saved>()
  const [error, setError] = useState('')
  useEffect(() => {
    let current = true
    Promise.all([getVehicle(id), vehicleQueue(id)]).then(([detail, flagged]) => {
      if (!current) return
      setVehicle(detail)
      setQueue(flagged)
      setError('')
    }).catch(reason => { if (current) setError(errorMessage(reason)) })
    return () => { current = false }
  }, [id, saved])

  const trace = saved?.trace
  const changes = saved?.changes
  return <section className="mx-auto max-w-6xl space-y-6 px-4 py-6 text-slate-900 sm:px-8">
    <Link to="/office/fleet" className={`inline-flex items-center gap-2 ${link}`}><ArrowLeftIcon aria-hidden />Fleet</Link>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {saved && <div role="status" className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900">
      <strong>{saved.message}</strong>
      {[trace?.before, trace?.after].map(item => item && <p key={item.lessonId}>
        {time(item.startsAt)} IST · Lesson #{item.lessonId} · {item.instructorName} (instructor #{item.instructorId}) · {item.learnerName} (learner #{item.learnerId})
      </p>)}
    </div>}
    {!vehicle && !error && <p role="status">Loading vehicle…</p>}
    {vehicle && <>
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-semibold tracking-tight">{vehicle.label}</h1>
            <FleetStatus status={vehicle.status} />
          </div>
          <p className="mt-1 text-sm text-slate-600">{vehicle.plate} · {vehicle.vehicleType === 'car' ? 'Car' : 'Scooter'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className={button} onClick={() => setAction({ kind: 'garage' })}>Schedule garage visit</button>
          {vehicle.breakdowns.some(b => b.kind === 'breakdown' && !b.endsAt)
            ? <button className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white" onClick={() => setAction({ kind: 'restore' })}>Back in service</button>
            : <button className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white" onClick={() => setAction({ kind: 'breakdown' })}>Report breakdown</button>}
        </div>
      </header>
      {(changes || queue.length > 0) && <Contacts {...(changes ?? { moved: [], needsReschedule: queue })} />}
      <dl className="grid grid-cols-2 gap-5 rounded-xl bg-slate-100 p-5 sm:grid-cols-3 lg:grid-cols-5">
        {[
          ['Next service', fleetDate(vehicle.nextServiceDueOn)], ['Paper expiry', fleetDate(vehicle.nearestPaperExpiry)],
          ['Service costs', money(vehicle.totals.servicePaise)], ['Fuel costs', money(vehicle.totals.fuelPaise)],
          ['Total costs', money(vehicle.totals.totalPaise)],
        ].map(([label, value]) => <div key={label}>
          <dt className="text-sm text-slate-600">{label}</dt><dd className="mt-1 font-semibold tabular-nums">{value}</dd>
        </div>)}
      </dl>
      <Records vehicle={vehicle} open={setAction} />
      {action && <FleetForm vehicle={vehicle} action={action} close={() => setAction(undefined)}
        saved={result => { setAction(undefined); setSaved(result) }} />}
    </>}
  </section>
}

export function FleetDetailPage() {
  const { id } = useParams()
  if (!id || !/^[1-9]\d*$/.test(id)) return <p role="alert">Invalid vehicle number.</p>
  return <Detail key={id} id={Number(id)} />
}
