import { CaretRight, FileText, IdentificationCard, Receipt, Star, type Icon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/ui'

const LINKS: { to: string; label: string; text: string; icon: Icon }[] = [
  { to: '/learner/documents', label: 'Documents and form', text: 'ID, address proof, photo, and your enrolment form', icon: FileText },
  { to: '/learner/licence', label: 'Licence dates', text: 'Earliest test date, expiry, and your test booking', icon: IdentificationCard },
  { to: '/learner/bills', label: 'Bills', text: 'What you have paid and what is left', icon: Receipt },
  { to: '/learner/review', label: 'Review', text: 'Tell us how it went after you pass', icon: Star },
]

export default function MorePage() {
  return (
    <>
      <PageHeader title="More" />
      <ul className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white">
        {LINKS.map(({ to, label, text, icon: IconFor }) => (
          <li key={to}>
            <Link to={to} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-slate-50">
              <IconFor className="size-6 shrink-0 text-brand-700" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-slate-900">{label}</span>
                <span className="block text-sm text-slate-600">{text}</span>
              </span>
              <CaretRight className="size-5 shrink-0 text-slate-400" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
