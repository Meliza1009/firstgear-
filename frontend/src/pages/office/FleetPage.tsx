import { ArrowRight, CarProfile, Moped, Plus, WarningCircle } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { listVehicles, type Vehicle } from '../../api/fleet'
import { getSettings } from '../../api/lookups'
import { Alert, Badge, Button, Empty, PageHeader, PageSpinner, useToast } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { daysFromToday, formatPlainDate, puneDate } from '../../lib/format'
import { FleetVehicleSheet } from './FleetVehicleSheet'

export const fleetDate = (value?: string | null) => value ? formatPlainDate(value) : 'Not recorded'

const statuses = {
  available: ['Available', 'success'],
  breakdown: ['Breakdown', 'danger'],
  garage: ['In garage', 'warning'],
  inactive: ['Inactive', 'neutral'],
} as const

export function FleetStatus({ vehicle }: { vehicle: Vehicle }) {
  const { status, insuranceExpiresOn } = vehicle
  if (status === 'available' && insuranceExpiresOn && insuranceExpiresOn < puneDate()) return <Badge tone="danger">Expired cover</Badge>
  const [label, tone] = statuses[status]
  return <Badge tone={tone}><span aria-hidden className="size-1.5 rounded-full bg-current" />{label}</Badge>
}

const columns = 'grid-cols-2 gap-x-3 @2xl:grid-cols-[minmax(8.75rem,1.5fr)_6rem_repeat(3,1fr)_4rem]'

function DueDate({ title, date, days }: { title: string; date?: string | null; days: number }) {
  const remaining = date ? daysFromToday(date) : null
  const warning = remaining !== null && remaining <= days
  return (
    <div>
      <p className="mb-0.5 text-xs font-medium text-gray-600 @2xl:hidden">{title}</p>
      <span className={warning ? remaining < 0 ? 'font-semibold text-red-800' : 'font-semibold text-amber-800' : 'text-gray-700'}>
        {fleetDate(date)}
      </span>
    </div>
  )
}

export function FleetPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [adding, setAdding] = useState(false)
  const { data, error, loading, reload } = useLoad(listVehicles, [])
  const settings = useLoad(getSettings, [])
  const warningDays = Number(settings.data?.vehicle_reminder_days ?? 14)
  const available = data?.filter(row => row.status === 'available' && (!row.insuranceExpiresOn || row.insuranceExpiresOn >= puneDate()))
  return (
    <>
      <PageHeader title="Fleet" description={data && `${available?.length} of ${data.length} vehicles in service today.`}
        actions={<Button onClick={() => setAdding(true)}><Plus size={18} weight="bold" aria-hidden />Add vehicle</Button>} />
      {error ? <Alert tone="danger" title={error}><Button className="mt-2" variant="secondary" onClick={reload}>Try again</Button></Alert>
        : !data || loading ? <PageSpinner label="Loading vehicles" /> : data.length === 0
        ? <Empty title="No vehicles on file" icon={CarProfile}>Add the school’s first vehicle to start scheduling lessons.</Empty>
        : <section aria-label="Vehicles" className="@container overflow-hidden rounded-2xl bg-white shadow-surface ring-1 ring-gray-200">
          <div aria-hidden className={`hidden border-b border-gray-200 bg-gray-50 px-5 py-3 text-sm font-semibold text-gray-600 @2xl:grid ${columns}`}>
            <span>Vehicle</span><span>Status</span><span>Next service</span><span>Paper expiry</span><span>Insurance ends</span>
          </div>
          <ul className="divide-y divide-gray-200">
            {data.map(v => {
              const Icon = v.vehicleType === 'car' ? CarProfile : Moped
              const conflicts = v.lessonsAfterInsurance ?? 0
              return <li key={v.id}>
                <Link to={`/office/fleet/${v.id}`} className={`group grid items-center gap-y-3 p-4 text-sm transition-colors hover:bg-gray-50 focus-visible:-outline-offset-2 @2xl:px-5 ${columns}`}>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                      <Icon weight="duotone" aria-hidden size={24} />
                    </span>
                    <div className="wrap-anywhere">
                      <span className="sr-only">{v.vehicleType} </span>
                      <p className="text-base font-semibold text-gray-950">{v.label}</p>
                      <p className="font-sign text-sm tracking-wide text-gray-600">{v.plate}</p>
                    </div>
                  </div>
                  <div className="justify-self-end @2xl:justify-self-start">
                    <FleetStatus vehicle={v} />
                  </div>
                  <DueDate title="Next service" date={v.nextServiceDueOn} days={warningDays} />
                  <DueDate title="Paper expiry" date={v.nearestPaperExpiry} days={warningDays} />
                  <DueDate title="Insurance ends" date={v.insuranceExpiresOn} days={warningDays} />
                  <span className="flex items-center justify-end gap-1 font-semibold text-brand-700">Details<ArrowRight aria-hidden className="transition-transform group-hover:translate-x-0.5" /></span>
                  {(!v.insuranceExpiresOn || conflicts > 0) && (
                    <p className={`col-span-full flex items-center gap-1.5 font-medium ${conflicts ? 'text-red-800' : 'text-amber-800'}`}>
                      <WarningCircle weight="fill" size={17} aria-hidden className="shrink-0" />
                      {conflicts ? `${conflicts} ${conflicts === 1 ? 'lesson' : 'lessons'} after insurance expiry` : 'Insurance date missing'}
                    </p>
                  )}
                </Link>
              </li>
            })}
          </ul>
        </section>}
      {adding && <FleetVehicleSheet onClose={() => setAdding(false)} onSaved={saved => {
        toast.success(`${saved.label} added`)
        navigate(`/office/fleet/${saved.id}`)
      }} />}
    </>
  )
}
