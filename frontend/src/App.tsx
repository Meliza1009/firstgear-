import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/context'
import { RequireRole } from './auth/RequireRole'
import { PageSpinner } from './components/ui'
import { MobileLayout } from './layouts/MobileLayout'
import { StaffLayout } from './layouts/StaffLayout'
import { HOME, INSTRUCTOR_TABS, LEARNER_TABS, PARENT_TABS } from './navigation'
import NotFoundPage from './pages/NotFoundPage'

const LoginPage = lazy(() => import('./pages/LoginPage'))
const TodayPage = lazy(() => import('./pages/office/TodayPage'))
const EnrolPage = lazy(() => import('./pages/office/EnrolPage'))
const LearnersPage = lazy(() => import('./pages/office/LearnersPage'))
const LearnerDetailPage = lazy(() => import('./pages/office/LearnerDetailPage'))
const InstructorsPage = lazy(() => import('./pages/office/InstructorsPage'))
const LicencesPage = lazy(() => import('./pages/office/LicencesPage'))
const BillingPage = lazy(() => import('./pages/office/BillingPage'))
const InvoicePage = lazy(() => import('./pages/office/InvoicePage'))
const DashboardPage = lazy(() => import('./pages/owner/DashboardPage'))
const DayPage = lazy(() => import('./pages/instructor/DayPage'))
const LessonPage = lazy(() => import('./pages/instructor/LessonPage'))
const InstructorLearnersPage = lazy(() => import('./pages/instructor/LearnersPage'))
const BreakdownPage = lazy(() => import('./pages/instructor/BreakdownPage'))
const HomePage = lazy(() => import('./pages/learner/HomePage'))
const LessonsPage = lazy(() => import('./pages/learner/LessonsPage'))
const ProgressPage = lazy(() => import('./pages/learner/ProgressPage'))
const PracticePage = lazy(() => import('./pages/learner/PracticePage'))
const DocumentsPage = lazy(() => import('./pages/learner/DocumentsPage'))
const LicencePage = lazy(() => import('./pages/learner/LicencePage'))
const BillsPage = lazy(() => import('./pages/learner/BillsPage'))
const ReviewPage = lazy(() => import('./pages/learner/ReviewPage'))
const ParentPage = lazy(() => import('./pages/parent/ParentPage'))
const SettingsPage = lazy(() => import('./pages/owner/SettingsPage'))
const AccountPage = lazy(() => import('./pages/AccountPage'))
const MorePage = lazy(() => import('./pages/learner/MorePage'))
const EnquiriesPage = lazy(() => import('./pages/office/EnquiriesPage'))
const FleetPage = lazy(() => import('./pages/office/FleetPage').then(({ FleetPage }) => ({ default: FleetPage })))
const FleetDetailPage = lazy(() => import('./pages/office/FleetDetailPage').then(({ FleetDetailPage }) => ({ default: FleetDetailPage })))

function AccountLayout() {
  const { user } = useAuth()
  switch (user?.role) {
    case 'instructor': return <MobileLayout tabs={INSTRUCTOR_TABS} />
    case 'learner': return <MobileLayout tabs={LEARNER_TABS} />
    case 'parent': return <MobileLayout tabs={PARENT_TABS} />
    default: return <StaffLayout />
  }
}

function Home() {
  const { user, ready } = useAuth()
  if (!ready) return <PageSpinner />
  return <Navigate to={user ? HOME[user.role] : '/login'} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Suspense fallback={<PageSpinner />}><LoginPage /></Suspense>} />

      <Route element={<RequireRole roles={['owner', 'office']} />}>
        <Route element={<StaffLayout />}>
          <Route path="/office" element={<TodayPage />} />
          <Route path="/office/enquiries" element={<EnquiriesPage />} />
          <Route path="/office/enrol/:enquiryId" element={<EnrolPage />} />
          <Route path="/office/learners" element={<LearnersPage />} />
          <Route path="/office/learners/:id" element={<LearnerDetailPage />} />
          <Route path="/office/instructors" element={<InstructorsPage />} />
          <Route path="/office/licences" element={<LicencesPage />} />
          <Route path="/office/fleet" element={<FleetPage />} />
          <Route path="/office/fleet/:id" element={<FleetDetailPage />} />
          <Route path="/office/billing" element={<BillingPage />} />
          <Route path="/office/billing/:invoiceId" element={<InvoicePage />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['owner']} />}>
        <Route element={<StaffLayout />}>
          <Route path="/owner/settings" element={<SettingsPage />} />
          <Route path="/owner" element={<DashboardPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['instructor']} />}>
        <Route element={<MobileLayout tabs={INSTRUCTOR_TABS} />}>
          <Route path="/instructor" element={<DayPage />} />
          <Route path="/instructor/lessons/:id" element={<LessonPage />} />
          <Route path="/instructor/learners" element={<InstructorLearnersPage />} />
          <Route path="/instructor/breakdown" element={<BreakdownPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['learner']} />}>
        <Route element={<MobileLayout tabs={LEARNER_TABS} />}>
          <Route path="/learner" element={<HomePage />} />
          <Route path="/learner/lessons" element={<LessonsPage />} />
          <Route path="/learner/progress" element={<ProgressPage />} />
          <Route path="/learner/practice" element={<PracticePage />} />
          <Route path="/learner/documents" element={<DocumentsPage />} />
          <Route path="/learner/licence" element={<LicencePage />} />
          <Route path="/learner/bills" element={<BillsPage />} />
          <Route path="/learner/review" element={<ReviewPage />} />
          <Route path="/learner/more" element={<MorePage />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['parent']} />}>
        <Route element={<MobileLayout tabs={PARENT_TABS} />}>
          <Route path="/parent" element={<ParentPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['owner', 'office', 'instructor', 'learner', 'parent']} />}>
        <Route element={<AccountLayout />}>
          <Route path="/account" element={<AccountPage />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
