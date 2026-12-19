import { ArrowLeft, CaretRight, MagnifyingGlass, UsersThree } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { searchLearners } from '../../api/learners'
import { ProgressCard } from '../../components/ProgressCard'
import { Alert, Button, Empty, PageHeader, Skeleton, TextField } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { formatPhone, initials } from '../../lib/format'
import type { LearnerSummary } from '../../types'

function Results({ query, onChoose }: { query: string; onChoose: (learner: LearnerSummary) => void }) {
  const { data, loading, error, reload } = useLoad(() => searchLearners(query), [query])
  if (loading) return <div role="status" aria-label="Searching"><Skeleton className="h-28 rounded-xl" /></div>
  if (error) return (
    <Alert tone="danger">
      <p>{error}</p>
      <Button variant="secondary" size="sm" className="mt-2" onClick={reload}>Try again</Button>
    </Alert>
  )
  if (!data?.length) return <Empty icon={UsersThree} title="No matching learners">Check the spelling or try the learner’s phone number.</Empty>

  return (
    <ul className="divide-y divide-gray-100 rounded-2xl bg-white shadow-surface ring-1 ring-gray-200">
      {data.map((learner) => (
        <li key={learner.id}>
          <button type="button" onClick={() => onChoose(learner)} className="flex w-full items-center gap-3 rounded-xl p-4 text-left transition-colors hover:bg-brand-50">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700" aria-hidden>{initials(learner.fullName)}</span>
            <span className="min-w-0 flex-1 wrap-anywhere">
              <span className="block font-semibold text-gray-950">{learner.fullName}</span>
              <span className="text-sm text-gray-600 tabular-nums">{learner.learnerCode} · {formatPhone(learner.phone)}</span>
            </span>
            <CaretRight className="size-5 shrink-0 text-gray-500" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  )
}

export default function LearnersPage() {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<LearnerSummary | null>(null)
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 250)
    return () => clearTimeout(timer)
  }, [query])

  if (selected) return (
    <div className="wrap-anywhere">
      <Button variant="ghost" onClick={() => setSelected(null)} className="mb-2 -ml-4">
        <ArrowLeft size={18} aria-hidden /> Back to results
      </Button>
      <PageHeader title={selected.fullName} description={selected.learnerCode} />
      <ProgressCard learnerId={selected.id} />
    </div>
  )

  return (
    <>
      <PageHeader title="Learner progress" />
      <TextField
        className="mb-5"
        label="Find a learner"
        icon={MagnifyingGlass}
        type="search"
        autoComplete="off"
        placeholder="Name, phone or learner code"
        value={query}
        onChange={event => setQuery(event.target.value)}
      />
      {query.trim().length < 2 ? (
        <Empty icon={UsersThree} title="Look up a learner">Enter at least two characters to see matching learners and review their progress.</Empty>
      ) : search !== query.trim() ? (
        <Skeleton className="h-28 rounded-xl" />
      ) : (
        <Results key={search} query={search} onChoose={setSelected} />
      )}
    </>
  )
}
