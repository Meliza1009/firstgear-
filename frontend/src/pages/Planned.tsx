import { ArrowRight, CarProfile, ChatsCircle } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import roadworks from '../assets/roadworks.svg'
import { useAuth } from '../auth/context'
import { PageHeader } from '../components/ui'

const SHORTCUTS = [
  { to: '/office/enquiries', icon: ChatsCircle, title: 'Enquiries', text: 'Follow up with learners and book trials.' },
  { to: '/office/fleet', icon: CarProfile, title: 'Fleet', text: 'Check vehicle availability and service dates.' },
]

function SchoolShortcuts() {
  return (
    <nav aria-label="Quick links" className="mb-6 grid gap-4 sm:grid-cols-2">
      {SHORTCUTS.map(({ to, icon: IconFor, title, text }) => (
        <Link key={to} to={to} className="group flex items-center gap-4 rounded-2xl bg-white p-5 shadow-surface ring-1 ring-gray-200 transition hover:-translate-y-0.5 hover:ring-brand-300 xl:p-6">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
            <IconFor size={28} weight="duotone" aria-hidden />
          </span>
          <div className="flex-1">
            <h2 className="text-lg font-semibold text-gray-950">{title}</h2>
            <p className="mt-0.5 text-[15px] text-gray-600">{text}</p>
          </div>
          <ArrowRight weight="bold" aria-hidden className="size-5 shrink-0 text-brand-600 transition-transform group-hover:translate-x-1" />
        </Link>
      ))}
    </nav>
  )
}

/** Keep unfinished routes identifiable without showing internal roadmap references. */
export function Planned({ code, title, summary }: { code: string; title: string; summary: string }) {
  const { user } = useAuth()
  const officeHome = code === 'O1'
  const firstName = user?.fullName.trim().split(/\s+/)[0]
  return (
    <div className="animate-rise wrap-anywhere">
      <PageHeader title={officeHome && firstName ? `Welcome, ${firstName}` : title} />
      {officeHome && <SchoolShortcuts />}
      <section className="flex flex-col-reverse items-center justify-between gap-5 rounded-2xl bg-white px-6 py-9 text-center shadow-surface ring-1 ring-gray-200 sm:flex-row sm:gap-8 sm:p-9 sm:text-left xl:p-12">
        <div className="max-w-md">
          {officeHome && <h2 className="mb-3 text-2xl font-bold text-gray-950">Today’s timetable</h2>}
          <span className="inline-flex items-center gap-2 rounded-md bg-brand-50 px-2.5 py-1 font-sign text-sm font-semibold tracking-wide text-brand-800">
            Coming soon
          </span>
          <p className="mt-3 leading-relaxed text-gray-600">{summary}</p>
          {code === 'O4' && <Link to="/office/enquiries" className="mt-4 inline-block font-semibold text-brand-700 hover:underline">Back to enquiries</Link>}
        </div>
        <img src={roadworks} alt="" className="w-48 sm:w-1/3 sm:max-w-72" />
      </section>
    </div>
  )
}
