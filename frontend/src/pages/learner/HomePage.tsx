import { ArrowRight, CalendarBlank, CalendarPlus, CarProfile, CaretRight, MapPin, Signature, SteeringWheel } from '@phosphor-icons/react'
import { Link } from 'react-router-dom'
import { getEnrolmentForm } from '../../api/documents'
import { getLearner, type LearnerCourse } from '../../api/learners'
import { listLessons } from '../../api/lessons'
import road from '../../assets/ghats.webp'
import { useAuth } from '../../auth/context'
import { NoticePreview } from '../../components/Notifications'
import { Alert, Button, buttonClass, Card, PageHeader, Skeleton } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { daysFromToday, formatDay, formatLongDate, formatTime, puneDate, schoolNow } from '../../lib/format'
import type { Lesson } from '../../types'

function NextLesson({ lesson, canBook }: { lesson?: Lesson; canBook: boolean }) {
  const day = lesson && daysFromToday(puneDate(lesson.startsAt))
  const started = lesson && Date.parse(lesson.startsAt) <= schoolNow().getTime()
  const date = !lesson ? 'Nothing booked' : day === 0 ? 'Today' : day === 1 ? 'Tomorrow' : formatDay(lesson.startsAt)

  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-surface ring-1 ring-gray-200">
      <div className="relative isolate flex min-h-36 flex-col justify-center bg-[#bbe6fb] px-5 py-5 sm:min-h-44 sm:px-6">
        <img src={road} alt="" className="absolute inset-y-0 right-0 -z-10 h-full w-[45%] mask-l-from-55% object-cover object-bottom" />
        <h2 className="flex items-center gap-2 text-sm font-semibold text-brand-900">
          <CalendarBlank size={18} weight="bold" aria-hidden />{started ? 'Lesson in progress' : 'Next lesson'}
        </h2>
        <p className="mt-1 max-w-[60%] text-[1.625rem] leading-tight font-bold tracking-tight text-gray-950 sm:text-4xl">{date}</p>
        {lesson && (
          <p className="mt-1 max-w-[60%] text-[15px] font-semibold text-gray-900 tabular-nums sm:text-lg">
            <time dateTime={lesson.startsAt}>{formatTime(lesson.startsAt)}</time> – <time dateTime={lesson.endsAt}>{formatTime(lesson.endsAt)}</time>
          </p>
        )}
      </div>
      <div className="p-5 sm:p-6">
        {lesson && (
          <div className="mb-4 flex flex-wrap gap-x-6 gap-y-2 text-[15px] text-gray-800">
            <p className="flex items-center gap-2"><SteeringWheel className="size-5 shrink-0 text-brand-600" aria-hidden />{lesson.instructorName}</p>
            <p className="flex items-center gap-2"><CarProfile className="size-5 shrink-0 text-brand-600" aria-hidden />{lesson.vehicleLabel}</p>
            <p className="flex w-full items-start gap-2">
              <MapPin className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden />
              {lesson.pickup ? `Pick-up · ${lesson.pickupAddress || 'Home'}` : 'Meet at the driving school'}
            </p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {canBook && (
            <Link to="/learner/lessons?book=1" className={`${buttonClass()} grow sm:grow-0`}>
              <CalendarPlus size={19} weight="bold" aria-hidden />Book a lesson
            </Link>
          )}
          <Link to="/learner/lessons" className={`${buttonClass('secondary')} grow sm:grow-0`}>
            All lessons <ArrowRight size={17} aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  )
}

function FormPrompt({ course }: { course: LearnerCourse }) {
  const form = useLoad(() => getEnrolmentForm(course.enrolmentId), [course.enrolmentId])
  if (form.loading || form.data?.signedAt) return null
  return (
    <Link
      to={`/learner/documents?enrolmentId=${course.enrolmentId}`}
      className="flex items-center gap-3 rounded-xl bg-orange-50 p-4 text-orange-950 ring-1 ring-orange-200 transition-colors hover:bg-orange-100"
    >
      <Signature className="size-6 shrink-0 text-orange-700" weight="bold" aria-hidden />
      <div className="flex-1">
        <p className="font-semibold">{form.error ? 'Check your enrolment form' : 'Sign your enrolment form'}</p>
        <p className="text-sm">{course.name}{form.error && ' · Couldn’t check signature status'}</p>
      </div>
      <CaretRight size={18} aria-hidden />
    </Link>
  )
}

function CourseProgress({ courses }: { courses: LearnerCourse[] }) {
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 className="text-xl font-bold text-gray-950">{courses.length === 1 ? 'Your course' : 'Your courses'}</h2>
        <Link to="/learner/progress" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
          View progress <ArrowRight size={16} aria-hidden />
        </Link>
      </div>
      {courses.length === 0 && <p className="text-[15px] text-gray-600">Contact the office to enrol in a course.</p>}
      <ul className="divide-y divide-gray-200">
        {courses.map(({ enrolmentId, name, counts }) => (
          <li key={enrolmentId} className="py-4 first:pt-2 last:pb-0">
            <div className="flex flex-wrap justify-between gap-x-2 text-[15px]">
              <p className="font-semibold">{name}</p>
              <p className="font-semibold text-brand-700">{counts.left} {counts.left === 1 ? 'lesson' : 'lessons'} left</p>
            </div>
            <div className="my-2.5 h-2 overflow-hidden rounded-full bg-brand-100" aria-hidden>
              <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.min(100, counts.counted / Math.max(1, counts.entitled) * 100)}%` }} />
            </div>
            <p className="text-sm text-gray-600 tabular-nums">{counts.counted} of {counts.entitled} used · {counts.left - counts.bookable} booked</p>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function LearnerHome({ learnerId }: { learnerId: number }) {
  const lessons = useLoad(() => listLessons({ learnerId }), [learnerId])
  const profile = useLoad(() => getLearner(learnerId), [learnerId])
  const active = profile.data?.courses.filter((course) => course.status === 'active') ?? []
  const booked = lessons.data?.filter((lesson) => lesson.status === 'booked')
  const now = schoolNow().getTime()
  const next = booked?.find((lesson) => !lesson.needsReschedule && Date.parse(lesson.endsAt) > now)
  const flagged = booked?.some((lesson) => lesson.needsReschedule)

  return (
    <div className="animate-rise space-y-4 sm:space-y-5">
      {flagged && (
        <Alert tone="warning" title="A lesson needs a new time">
          <Link to="/learner/lessons" className="inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4">
            Review lessons <ArrowRight size={16} aria-hidden />
          </Link>
        </Alert>
      )}
      {lessons.error ? (
        <Alert tone="danger" title="Couldn’t load your lessons">
          <p>{lessons.error}</p>
          <Button className="mt-2" variant="secondary" onClick={lessons.reload}>Try again</Button>
        </Alert>
      ) : lessons.loading ? <Skeleton className="h-64 rounded-2xl" /> : <NextLesson lesson={next} canBook={active.length > 0} />}
      {active.map((course) => <FormPrompt key={course.enrolmentId} course={course} />)}
      {profile.error ? (
        <Alert tone="warning" title="Couldn’t load your courses">
          <p>{profile.error}</p>
          <Button className="mt-2" variant="secondary" onClick={profile.reload}>Try again</Button>
        </Alert>
      ) : profile.loading ? <Skeleton className="h-36 rounded-2xl" /> : <CourseProgress courses={profile.data?.courses ?? []} />}
    </div>
  )
}

export default function HomePage() {
  const { user } = useAuth()
  const firstName = user?.fullName.trim().split(/\s+/)[0]
  return (
    <div className="wrap-anywhere">
      <PageHeader title={firstName ? `Hi, ${firstName}` : 'Home'} description={formatLongDate(puneDate())} />
      {user?.learnerId
        ? <LearnerHome key={user.learnerId} learnerId={user.learnerId} />
        : <Alert tone="warning">Contact the office to link a learner record to this account.</Alert>}
      <div className="mt-5"><NoticePreview /></div>
    </div>
  )
}
