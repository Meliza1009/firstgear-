import { UsersThree } from '@phosphor-icons/react'
import { useState } from 'react'
import { getLinkedLearners } from '../../api/training'
import { useAuth } from '../../auth/context'
import { Invoices } from '../../components/Invoices'
import { ProgressCard } from '../../components/ProgressCard'
import { Alert, Button, Empty, PageHeader, SelectField, Skeleton } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'

export default function ParentPage() {
  const { user } = useAuth()
  if (user?.role !== 'parent') return null
  return <LinkedLearners key={user.id} parentId={user.id} />
}

function LinkedLearners({ parentId }: { parentId: number }) {
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const { data, error, loading, reload } = useLoad(() => getLinkedLearners(parentId), [parentId])
  const current = data?.find(learner => learner.id === selectedId) ?? data?.[0]
  return (
    <>
      <PageHeader title="Learner progress" />
      {error ? (
        <Alert tone="danger">
          <p>{error}</p>
          <Button variant="secondary" className="mt-3" onClick={reload}>Try again</Button>
        </Alert>
      ) : loading ? <Skeleton className="h-64 rounded-xl" /> : !current || !data ? (
        <Empty icon={UsersThree} title="No learners linked">Contact the school office to link a learner to this account.</Empty>
      ) : (
        <>
          {data.length > 1 ? (
            <SelectField className="mb-5" label="Learner" value={current.id} onChange={event => setSelectedId(Number(event.target.value))}>
              {data.map(learner => <option key={learner.id} value={learner.id}>{learner.fullName} · {learner.learnerCode}</option>)}
            </SelectField>
          ) : (
            <p className="mb-4 flex flex-wrap items-baseline gap-x-2 wrap-anywhere">
              <span className="text-xl font-semibold text-gray-950">{current.fullName}</span>
              <span className="text-sm text-gray-600">{current.learnerCode}</span>
            </p>
          )}
          <div key={current.id} className="space-y-5">
            <ProgressCard learnerId={current.id} />
            {current.paysForCourse === true && <Invoices learnerId={current.id} />}
          </div>
        </>
      )}
    </>
  )
}
