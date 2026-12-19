import { useAuth } from '../../auth/context'
import { ProgressCard } from '../../components/ProgressCard'
import { Alert, PageHeader } from '../../components/ui'

export default function ProgressPage() {
  const learnerId = useAuth().user?.learnerId
  return (
    <>
      <PageHeader title="My progress" />
      {learnerId ? <ProgressCard learnerId={learnerId} /> : <Alert tone="warning">Ask the school office to link your learner account.</Alert>}
    </>
  )
}
