import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/context'
import { RequireRole } from './auth/RequireRole'
import { PageSpinner } from './components/ui'
import { MobileLayout } from './layouts/MobileLayout'
import { StaffLayout } from './layouts/StaffLayout'
import { HOME, INSTRUCTOR_TABS, LEARNER_TABS, PARENT_TABS } from './navigation'
import MorePage from './pages/learner/MorePage'
import LoginPage from './pages/LoginPage'
import EnquiriesPage from './pages/office/EnquiriesPage'
import NotFoundPage from './pages/NotFoundPage'
import { Planned } from './pages/Planned'

function Home() {
  const { user, ready } = useAuth()
  if (!ready) return <PageSpinner />
  return <Navigate to={user ? HOME[user.role] : '/login'} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<LoginPage />} />

      <Route element={<RequireRole roles={['owner', 'office']} />}>
        <Route element={<StaffLayout />}>
          <Route path="/office" element={<Planned code="O1" title="Today" step="FE-6" />} />
          <Route path="/office/enquiries" element={<EnquiriesPage />} />
          <Route path="/office/enrol/:enquiryId" element={<Planned code="O4" title="Enrol" step="FE-4" />} />
          <Route path="/office/learners" element={<Planned code="O3" title="Learners" step="FE-13" />} />
          <Route path="/office/learners/:id" element={<Planned code="O3" title="Learner" step="FE-13" />} />
          <Route path="/office/instructors" element={<Planned code="O5" title="Instructors" step="FE-9" />} />
          <Route path="/office/licences" element={<Planned code="O6" title="Licences" step="FE-10" />} />
          <Route path="/office/billing" element={<Planned code="O8" title="Bills" step="FE-14" />} />
          <Route path="/office/billing/:invoiceId" element={<Planned code="O8" title="Bill" step="FE-14" />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['instructor']} />}>
        <Route element={<MobileLayout tabs={INSTRUCTOR_TABS} />}>
          <Route path="/instructor" element={<Planned code="I1" title="My day" step="FE-7" />} />
          <Route path="/instructor/lessons/:id" element={<Planned code="I2" title="Lesson" step="FE-7" />} />
          <Route path="/instructor/learners" element={<Planned code="I3" title="Learner progress" step="FE-7" />} />
          <Route path="/instructor/breakdown" element={<Planned code="I4" title="Report a breakdown" step="FE-7" />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['learner']} />}>
        <Route element={<MobileLayout tabs={LEARNER_TABS} />}>
          <Route path="/learner" element={<Planned code="L1" title="Home" step="FE-5" />} />
          <Route path="/learner/lessons" element={<Planned code="L2" title="Lessons" step="FE-5" />} />
          <Route path="/learner/progress" element={<Planned code="L3" title="My progress" step="FE-11" />} />
          <Route path="/learner/practice" element={<Planned code="L4" title="Practice test" step="FE-11" />} />
          <Route path="/learner/documents" element={<Planned code="L5" title="Documents and form" step="FE-11" />} />
          <Route path="/learner/licence" element={<Planned code="L6" title="Licence dates" step="FE-11" />} />
          <Route path="/learner/bills" element={<Planned code="L7" title="Bills" step="FE-15" />} />
          <Route path="/learner/review" element={<Planned code="L8" title="Review" step="FE-15" />} />
          <Route path="/learner/more" element={<MorePage />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['parent']} />}>
        <Route element={<MobileLayout tabs={PARENT_TABS} />}>
          <Route path="/parent" element={<Planned code="P1" title="Progress" step="FE-12" />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
