import { useAuth } from '../../auth/context'
import { Invoices } from '../../components/Invoices'
import { Alert, PageHeader } from '../../components/ui'

export default function BillsPage() {
  const { user } = useAuth()
  return (
    <>
      <PageHeader title="Bills and payments" />
      {user?.learnerId ? <Invoices learnerId={user.learnerId} /> : <Alert tone="danger">No learner is linked to this account.</Alert>}
    </>
  )
}
