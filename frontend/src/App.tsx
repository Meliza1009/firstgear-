import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/context'
import { RequireRole } from './auth/RequireRole'
import { PageSpinner } from './components/ui'
import { MobileLayout } from './layouts/MobileLayout'
import { StaffLayout } from './layouts/StaffLayout'
import { HOME, INSTRUCTOR_TABS, LEARNER_TABS, PARENT_TABS } from './navigation'
import LoginPage from './pages/LoginPage'
import NotFoundPage from './pages/NotFoundPage'
import { Planned } from './pages/Planned'

const MorePage = lazy(() => import('./pages/learner/MorePage'))
const EnquiriesPage = lazy(() => import('./pages/office/EnquiriesPage'))
const FleetPage = lazy(() => import('./pages/office/FleetPage').then(({ FleetPage }) => ({ default: FleetPage })))
const FleetDetailPage = lazy(() => import('./pages/office/FleetDetailPage').then(({ FleetDetailPage }) => ({ default: FleetDetailPage })))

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
          <Route path="/office" element={<Planned code="O1" title="Today" summary="The daily schedule will show each instructor’s lessons, driving tests and vehicle availability from 6 am to 8 pm." />} />
          <Route path="/office/enquiries" element={<EnquiriesPage />} />
          <Route path="/office/enrol/:enquiryId" element={<Planned code="O4" title="Enrol" summary="Choose a course for this learner, confirm their details and create their first bill." />} />
          <Route path="/office/learners" element={<Planned code="O3" title="Learners" summary="Find any learner by name, phone or learner code, and see their whole history with the school." />} />
          <Route path="/office/learners/:id" element={<Planned code="O3" title="Learner" summary="Profile, history, documents, courses with lessons left, progress, licence and bills for one learner." />} />
          <Route path="/office/instructors" element={<Planned code="O5" title="Instructors" summary="Shifts, sick days and leave. Marking someone absent moves their lessons, or flags the ones that need a new time." />} />
          <Route path="/office/licences" element={<Planned code="O6" title="Licences" summary="Where every learner stands, from documents to test result. Book tests in the car the learner practised in." />} />
          <Route path="/office/fleet" element={<FleetPage />} />
          <Route path="/office/fleet/:id" element={<FleetDetailPage />} />
          <Route path="/office/billing" element={<Planned code="O8" title="Bills" summary="Bills with the school fee, GST and government fees shown apart. Record cash, card and UPI payments, and see who still owes." />} />
          <Route path="/office/billing/:invoiceId" element={<Planned code="O8" title="Bill" summary="One bill with its lines, payments and balance, ready to print." />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['owner']} />}>
        <Route element={<StaffLayout />}>
          <Route path="/owner" element={<Planned code="W1" title="Dashboard" summary="Review income, outstanding balances, fleet costs, pass rates and enquiry conversion by day, week or month." />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['instructor']} />}>
        <Route element={<MobileLayout tabs={INSTRUCTOR_TABS} />}>
          <Route path="/instructor" element={<Planned code="I1" title="My day" summary="Today's lessons in order, with pick-up addresses and a button to call the learner." />} />
          <Route path="/instructor/lessons/:id" element={<Planned code="I2" title="Lesson" summary="The learner's progress at the top, then minutes, skills, ratings and a note for the next instructor." />} />
          <Route path="/instructor/learners" element={<Planned code="I3" title="Learner progress" summary="Any learner's skills and notes, so a substitute knows where to start." />} />
          <Route path="/instructor/breakdown" element={<Planned code="I4" title="Report a breakdown" summary="Report a vehicle that will not start. The office will receive an alert to help reschedule lessons." />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['learner']} />}>
        <Route element={<MobileLayout tabs={LEARNER_TABS} />}>
          <Route path="/learner" element={<Planned code="L1" title="Home" summary="Your next lesson and how many lessons you have left." />} />
          <Route path="/learner/lessons" element={<Planned code="L2" title="Lessons" summary="See the free times, then book, move or cancel a lesson." />} />
          <Route path="/learner/progress" element={<Planned code="L3" title="My progress" summary="Your skills and your instructors' notes after each lesson." />} />
          <Route path="/learner/practice" element={<Planned code="L4" title="Practice test" summary="Road-sign and traffic-rule practice tests, marked as soon as you finish." />} />
          <Route path="/learner/documents" element={<Planned code="L5" title="Documents and form" summary="Upload your ID, address proof and photo, and sign your enrolment form on the phone." />} />
          <Route path="/learner/licence" element={<Planned code="L6" title="Licence dates" summary="Your learner's licence dates, earliest test date and test booking." />} />
          <Route path="/learner/bills" element={<Planned code="L7" title="Bills" summary="What you have paid and what is left." />} />
          <Route path="/learner/review" element={<Planned code="L8" title="Review" summary="Tell the school how it went after you pass." />} />
          <Route path="/learner/more" element={<MorePage />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['parent']} />}>
        <Route element={<MobileLayout tabs={PARENT_TABS} />}>
          <Route path="/parent" element={<Planned code="P1" title="Progress" summary="Lessons used and left, skills and instructors' notes, read only." />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
