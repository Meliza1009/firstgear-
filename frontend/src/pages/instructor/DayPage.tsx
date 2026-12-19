import { ArrowRight, CalendarBlank, CaretLeft, CaretRight, MapPin, Phone, SteeringWheel } from '@phosphor-icons/react'
import { Link, useSearchParams } from 'react-router-dom'
import { getInstructorDay } from '../../api/instructor'
import { useAuth } from '../../auth/context'
import { Alert, Button, buttonClass, Empty, PageHeader, Skeleton } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { addDays, formatLongDate, formatPhone, formatTime, puneDate } from '../../lib/format'
import type { Lesson } from '../../types'
import { LessonBadge } from './LessonBadge'

const lessonKind = { course: 'Course', extra: 'Extra lesson', trial: 'Trial' }

function DayLesson({ lesson }: { lesson: Lesson }) {
  const phone = lesson.learnerPhone
  const booked = lesson.status === 'booked'
  return (
    <li className="overflow-hidden rounded-2xl bg-white shadow-surface ring-1 ring-gray-200">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 bg-gray-50 px-4 py-3 sm:px-6">
        <p className="font-semibold tabular-nums text-gray-950">
          {formatTime(lesson.startsAt)} – {formatTime(lesson.endsAt)}
        </p>
        <LessonBadge lesson={lesson} />
      </div>
      <div className="grid gap-4 px-4 py-5 sm:px-6">
        <div>
          <h2 className="text-xl font-bold wrap-anywhere text-gray-950">{lesson.learnerName}</h2>
          <p className="mt-1 flex items-center gap-2 text-[15px] font-medium text-gray-700">
            <SteeringWheel className="size-5 shrink-0 text-brand-600" weight="duotone" aria-hidden />
            {lesson.vehicleLabel} · {lessonKind[lesson.kind]}
          </p>
        </div>
        {booked && (
          <p className="flex items-start gap-2 text-[15px] wrap-anywhere text-gray-700">
            <MapPin className="mt-0.5 size-5 shrink-0 text-brand-600" weight="duotone" aria-hidden />
            {lesson.pickup ? lesson.pickupAddress || 'Confirm the pick-up address with the office.' : 'Meet at the driving school'}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {phone ? (
            <a href={`tel:${phone}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg font-semibold text-brand-700 tabular-nums hover:underline">
              <Phone size={19} weight="duotone" aria-hidden />
              {formatPhone(phone)}
            </a>
          ) : <span className="text-sm text-gray-600">Phone unavailable</span>}
          <Link
            to={`/instructor/lessons/${lesson.id}`}
            state={{ date: puneDate(lesson.startsAt) }}
            className={buttonClass(booked && !lesson.needsReschedule ? 'primary' : 'secondary')}
          >
            {booked ? 'Open lesson' : 'View lesson'} <ArrowRight size={16} weight="bold" aria-hidden />
          </Link>
        </div>
      </div>
    </li>
  )
}

export default function DayPage() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const today = puneDate()
  const dateParam = params.get('date')
  const date = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) && Number.isFinite(Date.parse(dateParam)) ? dateParam : today
  const changeDate = (next: string) => setParams(next === today ? {} : { date: next }, { replace: true })
  const instructorId = user?.instructorId
  const { data, loading, error, reload } = useLoad(() => getInstructorDay(instructorId, date), [instructorId, date])

  return (
    <>
      <PageHeader title="My day" actions={date !== today && <Button variant="secondary" onClick={() => changeDate(today)}>Today</Button>} />
      <div className="mb-5 flex items-center justify-between rounded-xl bg-gray-950 p-1 text-white">
        <button type="button" className="grid size-11 place-items-center rounded-lg hover:bg-white/10" onClick={() => changeDate(addDays(date, -1))} aria-label="Previous day">
          <CaretLeft size={19} aria-hidden />
        </button>
        <time dateTime={date} className="text-center text-[15px] font-semibold" aria-live="polite">{formatLongDate(date)}</time>
        <button type="button" className="grid size-11 place-items-center rounded-lg hover:bg-white/10" onClick={() => changeDate(addDays(date, 1))} aria-label="Next day">
          <CaretRight size={19} aria-hidden />
        </button>
      </div>
      {loading ? (
        <div role="status" aria-label="Loading lessons" className="grid gap-4">
          <Skeleton className="h-48 rounded-2xl" /><Skeleton className="h-48 rounded-2xl" />
        </div>
      ) : error ? (
        <Alert tone="danger" title="Could not load lessons">
          <p>{error}</p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={reload}>Try again</Button>
        </Alert>
      ) : !data?.length ? (
        <Empty icon={CalendarBlank} title="No lessons scheduled">Choose another day to see your lessons.</Empty>
      ) : (
        <ol className="grid gap-4">
          {data.map(lesson => <DayLesson key={lesson.id} lesson={lesson} />)}
        </ol>
      )}
    </>
  )
}
