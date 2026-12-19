import { CalendarBlank, CalendarPlus, CarProfile, MapPin, SteeringWheel } from '@phosphor-icons/react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { getLearner } from '../../api/learners'
import { lateCancellation, listLessons } from '../../api/lessons'
import { getSettings } from '../../api/lookups'
import { useAuth } from '../../auth/context'
import { BookLesson, LessonActions } from '../../components/LessonActions'
import { Alert, Badge, Button, Card, Empty, PageHeader, Skeleton } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { formatDay, formatTime, schoolNow } from '../../lib/format'
import type { Lesson, LessonStatus } from '../../types'

const LABEL: Record<LessonStatus, string> = {
  booked: 'Attendance pending', completed: 'Completed', cancelled: 'Cancelled', cancelled_late: 'Cancelled late', no_show: 'Missed',
}

type Action = { action: 'move' | 'cancel'; lesson: Lesson }

function LessonCard({ lesson, history, lateHours, onAction }: {
  lesson: Lesson; history: boolean; lateHours: number; onAction: (action: Action) => void
}) {
  const late = !history && lateCancellation(lesson, lateHours)
  const started = Date.parse(lesson.startsAt) <= schoolNow().getTime() && !lesson.needsReschedule
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[15px] font-semibold text-brand-700">{formatDay(lesson.startsAt)}</p>
        {history ? (
          <Badge tone={lesson.status === 'completed' ? 'success' : 'neutral'}>{LABEL[lesson.status]}</Badge>
        ) : lesson.needsReschedule ? (
          <Badge tone="warning">Needs a new time</Badge>
        ) : (
          <Badge tone="info">{started ? 'In progress' : lesson.kind === 'course' ? 'Course lesson' : lesson.kind === 'trial' ? 'Trial' : 'Extra lesson'}</Badge>
        )}
      </div>
      <h2 className="mt-1 text-[1.375rem] font-bold text-gray-950 tabular-nums">{formatTime(lesson.startsAt)} – {formatTime(lesson.endsAt)}</h2>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-[15px] text-gray-700">
        <p className="flex items-center gap-2"><SteeringWheel className="size-5 shrink-0 text-gray-500" aria-hidden />{lesson.instructorName}</p>
        <p className="flex items-center gap-2"><CarProfile className="size-5 shrink-0 text-gray-500" aria-hidden />{lesson.vehicleLabel}</p>
        {lesson.pickup && <p className="flex w-full items-start gap-2 wrap-anywhere"><MapPin className="mt-0.5 size-5 shrink-0 text-gray-500" aria-hidden />Pick-up · {lesson.pickupAddress || 'Home'}</p>}
      </div>
      {!history && !started && (
        <div className="mt-4 border-t border-gray-200 pt-4">
          {lesson.needsReschedule && <p className="mb-3 text-sm text-gray-700">You can move or cancel this lesson without using a lesson credit.</p>}
          {late && <p className="mb-3 text-sm text-amber-900">It’s too late to move this lesson. Cancelling now uses a lesson credit.</p>}
          <div className="flex flex-wrap gap-2">
            {!late && <Button variant="secondary" className="flex-1" onClick={() => onAction({ lesson, action: 'move' })}>Move lesson</Button>}
            <Button variant="ghost" className="flex-1" onClick={() => onAction({ lesson, action: 'cancel' })}>Cancel lesson</Button>
          </div>
        </div>
      )}
    </Card>
  )
}

export default function LessonsPage() {
  const learnerId = useAuth().user?.learnerId
  const [params, setParams] = useSearchParams()
  const [history, setHistory] = useState(false)
  const [action, setAction] = useState<Action | null>(null)
  const lessons = useLoad(() => learnerId ? listLessons({ learnerId }) : Promise.resolve([]), [learnerId])
  const profile = useLoad(() => learnerId ? getLearner(learnerId) : Promise.resolve(null), [learnerId])
  const settings = useLoad(getSettings, [])
  const courses = profile.data?.courses.filter(({ status }) => status === 'active') ?? []
  const now = schoolNow().getTime()
  const upcoming = (lesson: Lesson) => lesson.status === 'booked' && (lesson.needsReschedule || Date.parse(lesson.endsAt) > now)
  const upcomingLessons = lessons.data?.filter(upcoming) ?? []
  const visible = history ? lessons.data?.filter((lesson) => !upcoming(lesson)).reverse() : upcomingLessons

  function close() {
    setAction(null)
    if (params.has('book')) setParams({}, { replace: true })
  }

  function saved() {
    close()
    setHistory(false)
    lessons.reload()
    profile.reload()
  }

  if (!learnerId) return <Alert tone="warning">Contact the office to link a learner record to this account.</Alert>

  return (
    <>
      <PageHeader
        title="Lessons"
        actions={courses.length > 0 && (
          <Button onClick={() => setParams({ book: '1' }, { replace: true })}>
            <CalendarPlus weight="bold" size={19} aria-hidden />Book a lesson
          </Button>
        )}
      />
      {profile.error ? (
        <Alert tone="warning" title="Couldn’t load your courses" className="mb-4">
          <p>{profile.error}</p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={profile.reload}>Try again</Button>
        </Alert>
      ) : !profile.loading && !courses.length ? (
        <Alert className="mb-4">Contact the office to enrol in a course before booking.</Alert>
      ) : null}
      <div role="group" aria-label="Lesson list" className="mb-5 flex gap-6 border-b border-gray-200">
        {['Upcoming', 'History'].map((label, i) => (
          <button
            key={label}
            type="button"
            onClick={() => setHistory(i === 1)}
            aria-pressed={history === (i === 1)}
            className="min-h-11 border-b-[3px] border-transparent px-1 font-semibold text-gray-600 transition-colors hover:text-brand-700 aria-pressed:border-brand-600 aria-pressed:text-brand-700"
          >
            {label}
            {!i && lessons.data && <span className="ml-2 rounded-md bg-brand-100 px-2 py-0.5 text-sm text-brand-800">{upcomingLessons.length}</span>}
          </button>
        ))}
      </div>
      {lessons.error ? (
        <Alert tone="danger" title="Couldn’t load your lessons">
          <p>{lessons.error}</p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={lessons.reload}>Try again</Button>
        </Alert>
      ) : lessons.loading ? (
        <Skeleton className="h-52 rounded-2xl" />
      ) : !visible?.length ? (
        <Empty icon={CalendarBlank} title={history ? 'No lesson history' : 'No upcoming lessons'}>
          {history ? 'Your past and cancelled lessons will appear here.' : courses.length ? 'Book a lesson to choose your next driving time.' : 'Scheduled lessons will appear here.'}
        </Empty>
      ) : (
        <div className="space-y-4">
          {visible.map((lesson) => (
            <LessonCard key={lesson.id} lesson={lesson} history={history} lateHours={Number(settings.data?.late_cancel_hours ?? 3)} onAction={setAction} />
          ))}
        </div>
      )}
      {params.has('book') && courses.length > 0 && <BookLesson courses={courses} onClose={close} onSaved={saved} />}
      {action && <LessonActions {...action} onClose={close} onSaved={saved} />}
    </>
  )
}
