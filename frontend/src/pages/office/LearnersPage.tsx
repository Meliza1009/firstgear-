import { ArrowRight, MagnifyingGlass, Phone, UsersThree } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { searchLearners } from '../../api/learners'
import { Alert, Button, Empty, PageHeader, Skeleton, TextField } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { formatPhone, initials } from '../../lib/format'

function Matches({ query }: { query: string }) {
  // The API caps results at 20. A learner-code prefix opens a useful first page.
  const { data, loading, error, reload } = useLoad(() => searchLearners(query || 'FG-'), [query])
  if (error) {
    return (
      <Alert tone="danger" title="Unable to find learners">
        <p>{error}</p>
        <Button variant="secondary" size="sm" onClick={reload} className="mt-3">Try again</Button>
      </Alert>
    )
  }
  if (loading || !data) {
    return (
      <div role="status" aria-label="Searching learners" className="space-y-4 rounded-2xl bg-white p-5">
        {[1, 2, 3].map(row => <Skeleton key={row} className="h-12" />)}
      </div>
    )
  }
  if (!data.length) {
    return (
      <Empty icon={UsersThree} title={query ? 'No matching learners' : 'No learners on file'}>
        {query ? 'Try another spelling, a phone number or a learner code.' : 'Learners appear here after their first enquiry.'}
      </Empty>
    )
  }

  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-surface ring-1 ring-gray-200">
      <p className="border-b border-gray-200 bg-gray-50 px-4 py-3.5 text-sm font-semibold text-gray-600 sm:px-6">
        {data.length === 20 ? 'First 20 results · Refine your search to narrow the list' : `${data.length} ${data.length === 1 ? 'learner' : 'learners'}`}
      </p>
      <ul className="divide-y divide-gray-200">
        {data.map(person => (
          <li key={person.id}>
            <Link
              to={`/office/learners/${person.id}`}
              state={{ learnerQuery: query }}
              className="group grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-4 transition-colors hover:bg-brand-50/60 focus-visible:-outline-offset-2 sm:grid-cols-[auto_minmax(0,1fr)_minmax(7rem,0.6fr)_minmax(9rem,0.75fr)_auto] sm:gap-x-4 sm:px-6"
            >
              <span className="row-span-2 grid size-11 place-items-center rounded-full bg-brand-50 font-semibold text-brand-700 sm:row-span-1" aria-hidden>
                {initials(person.fullName)}
              </span>
              <div className="min-w-0 sm:contents">
                <p className="font-semibold wrap-anywhere text-gray-950">{person.fullName}</p>
                <p className="text-sm tabular-nums text-gray-600 sm:font-medium">{person.learnerCode}</p>
              </div>
              <span className="col-start-2 row-start-2 flex items-center gap-2 text-sm tabular-nums text-gray-700 sm:col-auto sm:row-auto sm:text-base">
                <Phone className="hidden size-4 shrink-0 text-gray-500 sm:block" aria-hidden />
                <span className="wrap-anywhere">{formatPhone(person.phone)}</span>
              </span>
              <span className="col-start-3 row-span-2 row-start-1 flex items-center gap-2 text-sm font-semibold text-brand-700 sm:col-auto sm:row-span-1 sm:row-start-auto">
                <span className="sr-only md:not-sr-only">View profile</span>
                <ArrowRight weight="bold" aria-hidden className="size-5 transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default function LearnersPage() {
  const location = useLocation()
  const [term, setTerm] = useState<string>(location.state?.learnerQuery ?? '')
  const query = term.trim()
  const [search, setSearch] = useState(query)
  useEffect(() => {
    const timer = setTimeout(() => setSearch(query), 220)
    return () => clearTimeout(timer)
  }, [query])

  return (
    <>
      <PageHeader title="Learners" />
      <TextField
        className="mb-6 max-w-xl"
        type="search"
        label="Find a learner"
        icon={MagnifyingGlass}
        placeholder="Name, phone or learner code"
        autoComplete="off"
        value={term}
        onChange={event => setTerm(event.target.value)}
      />
      <div aria-live="polite" aria-busy={query !== search}>
        {query.length === 1 ? <p className="text-gray-600">Enter at least two characters to search.</p>
          : query !== search ? <Skeleton className="h-40 rounded-2xl" />
          : <Matches key={search} query={search} />}
      </div>
    </>
  )
}
