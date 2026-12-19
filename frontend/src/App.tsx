import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/context'
import { RequireRole } from './auth/RequireRole'
import { PageSpinner } from './components/ui'
import { MobileLayout } from './layouts/MobileLayout'
import { StaffLayout } from './layouts/StaffLayout'
import { HOME, INSTRUCTOR_TABS, LEARNER_TABS, PARENT_TABS } from './navigation'
import MorePage from './pages/learner/MorePage'
import LoginPage from './pages/LoginPage'
import NotFoundPage from './pages/NotFoundPage'
import EnquiriesPage from './pages/office/EnquiriesPage'
import { FleetDetailPage } from './pages/office/FleetDetailPage'
import { FleetPage } from './pages/office/FleetPage'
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
          <Route path="/office" element={<Planned code="O1" title="Today" step="FE-6" summary="The day's timetable: instructors and vehicles as rows, 6 AM to 8 PM across, with lessons, test-day cars, absences and garage visits. Click a lesson to move or cancel it." />} />
          <Route path="/office/enquiries" element={<EnquiriesPage />} />
          <Route path="/office/enrol/:enquiryId" element={<Planned code="O4" title="Enrol" step="FE-4" summary="Turn an enquiry into an enrolment without retyping: course, date of birth, pick-up, preferences, logins and the first bill." />} />
          <Route path="/office/learners" element={<Planned code="O3" title="Learners" step="FE-13" summary="Find any learner by name, phone or learner code, and see their whole history with the school." />} />
          <Route path="/office/learners/:id" element={<Planned code="O3" title="Learner" step="FE-13" summary="Profile, history, documents, courses with lessons left, progress, licence and bills for one learner." />} />
          <Route path="/office/instructors" element={<Planned code="O5" title="Instructors" step="FE-9" summary="Shifts, sick days and leave. Marking someone absent moves their lessons, or flags the ones that need a new time." />} />
          <Route path="/office/licences" element={<Planned code="O6" title="Licences" step="FE-10" summary="Where every learner stands, from documents to test result. Book tests in the car the learner practised in." />} />
          <Route path="/office/fleet" element={<FleetPage />} />
          <Route path="/office/fleet/:id" element={<FleetDetailPage />} />
          <Route path="/office/billing" element={<Planned code="O8" title="Bills" step="FE-14" summary="Bills with the school fee, GST and government fees shown apart. Record cash, card and UPI payments, and see who still owes." />} />
          <Route path="/office/billing/:invoiceId" element={<Planned code="O8" title="Bill" step="FE-14" summary="One bill with its lines, payments and balance, ready to print." />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['owner']} />}>
        <Route element={<StaffLayout />}>
          <Route path="/owner" element={<Planned code="W1" title="Dashboard" step="DB-12" summary="Today, this week and this month: income, money owed, cost per vehicle, first-try pass rate and enquiry conversion." />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['instructor']} />}>
        <Route element={<MobileLayout tabs={INSTRUCTOR_TABS} />}>
          <Route path="/instructor" element={<Planned code="I1" title="My day" step="FE-7" summary="Today's lessons in order, with pick-up addresses and a button to call the learner." />} />
          <Route path="/instructor/lessons/:id" element={<Planned code="I2" title="Lesson" step="FE-7" summary="The learner's progress at the top, then minutes, skills, ratings and a note for the next instructor." />} />
          <Route path="/instructor/learners" element={<Planned code="I3" title="Learner progress" step="FE-7" summary="Any learner's skills and notes, so a substitute knows where to start." />} />
          <Route path="/instructor/breakdown" element={<Planned code="I4" title="Report a breakdown" step="FE-7" summary="Report a vehicle that will not start. The office is told at once and its lessons are moved." />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['learner']} />}>
        <Route element={<MobileLayout tabs={LEARNER_TABS} />}>
          <Route path="/learner" element={<Planned code="L1" title="Home" step="FE-5" summary="Your next lesson and how many lessons you have left." />} />
          <Route path="/learner/lessons" element={<Planned code="L2" title="Lessons" step="FE-5" summary="See the free times, then book, move or cancel a lesson." />} />
          <Route path="/learner/progress" element={<Planned code="L3" title="My progress" step="FE-11" summary="Your skills and your instructors' notes after each lesson." />} />
          <Route path="/learner/practice" element={<Planned code="L4" title="Practice test" step="FE-11" summary="Road-sign and traffic-rule practice tests, marked as soon as you finish." />} />
          <Route path="/learner/documents" element={<Planned code="L5" title="Documents and form" step="FE-11" summary="Upload your ID, address proof and photo, and sign your enrolment form on the phone." />} />
          <Route path="/learner/licence" element={<Planned code="L6" title="Licence dates" step="FE-11" summary="Your learner's licence dates, earliest test date and test booking." />} />
          <Route path="/learner/bills" element={<Planned code="L7" title="Bills" step="FE-15" summary="What you have paid and what is left." />} />
          <Route path="/learner/review" element={<Planned code="L8" title="Review" step="FE-15" summary="Tell the school how it went after you pass." />} />
          <Route path="/learner/more" element={<MorePage />} />
        </Route>
      </Route>

      <Route element={<RequireRole roles={['parent']} />}>
        <Route element={<MobileLayout tabs={PARENT_TABS} />}>
          <Route path="/parent" element={<Planned code="P1" title="Progress" step="FE-12" summary="Lessons used and left, skills and instructors' notes, read only." />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}
