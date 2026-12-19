import { CaretRight, FileText, IdentificationCard, Receipt, Star, type Icon } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/ui'

const LINKS: { to: string; label: string; text: string; icon: Icon }[] = [
  { to: '/learner/documents', label: 'Documents and form', text: 'ID, address proof, photo and your enrolment form', icon: FileText },
  { to: '/learner/licence', label: 'Licence dates', text: 'Earliest test date, expiry and your test booking', icon: IdentificationCard },
  { to: '/learner/bills', label: 'Bills', text: 'What you have paid and what is left', icon: Receipt },
  { to: '/learner/review', label: 'Review', text: 'Tell us how it went after you pass', icon: Star },
]

export default function MorePage() {
  return (
    <>
      <PageHeader title="More" />
      <ul className="animate-rise divide-y divide-gray-100 overflow-hidden rounded-2xl bg-white shadow-surface ring-1 ring-gray-200/80">
        {LINKS.map(({ to, label, text, icon: IconFor }) => (
          <li key={to}>
            <Link to={to} className="flex min-h-22 items-center gap-3.5 px-4 py-4 sm:px-6 transition-colors duration-150 hover:bg-gray-50">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                <IconFor className="size-[22px]" weight="duotone" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-semibold text-gray-950">{label}</span>
                <span className="mt-0.5 block text-sm text-gray-600">{text}</span>
              </span>
              <CaretRight className="size-5 shrink-0 text-gray-400" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
