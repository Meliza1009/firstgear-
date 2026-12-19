import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRightIcon, CarProfileIcon, MotorcycleIcon } from '@phosphor-icons/react'
import { errorMessage } from '../../api/client'
import { listVehicles, type Vehicle } from '../../api/fleet'

const dates = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })
export const fleetDate = (value: string | null) => value ? dates.format(new Date(value)) : 'Not recorded'

const statuses = {
  available: ['Available', 'text-emerald-800 bg-emerald-50'],
  breakdown: ['Breakdown', 'text-red-800 bg-red-50'],
  garage: ['In garage', 'text-amber-900 bg-amber-50'],
  inactive: ['Inactive', 'text-slate-600 bg-slate-100'],
}

export function FleetStatus({ status }: { status: Vehicle['status'] }) {
  const [label, style] = statuses[status]
  return <span className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-semibold ${style}`}>
    <span aria-hidden className="size-1.5 rounded-full bg-current" />{label}
  </span>
}

export function FleetPage() {
  const [vehicles, setVehicles] = useState<Vehicle[]>()
  const [error, setError] = useState('')
  useEffect(() => {
    let current = true
    listVehicles().then(rows => { if (current) setVehicles(rows) })
      .catch(reason => { if (current) setError(errorMessage(reason)) })
    return () => { current = false }
  }, [])

  return <section className="mx-auto max-w-6xl space-y-6 px-4 py-6 text-slate-900 sm:px-8">
    <header>
      <h1 className="text-3xl font-semibold tracking-tight">Fleet</h1>
      {vehicles && <p className="mt-1 text-sm text-slate-600">
        {vehicles.filter(v => v.status === 'available').length} of {vehicles.length} vehicles available
      </p>}
    </header>
    {error ? <p role="alert" className="text-red-700">{error}</p> : !vehicles
      ? <p role="status">Loading vehicles…</p> : vehicles.length === 0
        ? <p>No vehicles on file.</p> :
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white text-sm shadow-sm">
          <div className="hidden grid-cols-[1.3fr_1fr_1fr_1fr_5rem] gap-4 bg-slate-50 px-5 py-3 font-medium text-slate-600 md:grid">
            <span>Vehicle</span><span>Status</span><span>Next service</span><span>Paper expiry</span>
          </div>
          <ul className="divide-y divide-slate-200">
            {vehicles.map(v => {
              const Icon = v.vehicleType === 'car' ? CarProfileIcon : MotorcycleIcon
              return <li key={v.id}>
                <Link to={`/office/fleet/${v.id}`} className="grid grid-cols-2 items-center gap-4 px-5 py-4 hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-700 md:grid-cols-[1.3fr_1fr_1fr_1fr_5rem]">
                  <div className="flex items-center gap-3">
                    <Icon aria-hidden size={28} className="shrink-0 text-slate-500" />
                    <div><strong className="font-semibold">{v.label}</strong><p className="text-xs text-slate-500">{v.plate}</p></div>
                  </div>
                  <div><FleetStatus status={v.status} /></div>
                  <div><p className="text-xs text-slate-500 md:hidden">Next service</p>{fleetDate(v.nextServiceDueOn)}</div>
                  <div><p className="text-xs text-slate-500 md:hidden">Paper expiry</p>{fleetDate(v.nearestPaperExpiry)}</div>
                  <span className="flex items-center gap-1 font-medium text-blue-700 md:justify-end">Details <ArrowRightIcon aria-hidden /></span>
                </Link>
              </li>
            })}
          </ul>
        </div>}
  </section>
}
