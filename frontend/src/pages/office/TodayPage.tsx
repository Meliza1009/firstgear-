import { ArrowClockwise, CalendarBlank, CaretLeft, CaretRight, CarProfile, ChalkboardTeacher, ListDashes, Phone } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getRescheduleQueue, getSchoolDay } from '../../api/calendar'
import { errorMessage } from '../../api/client'
import { markNoShow } from '../../api/instructor'
import { LessonActions } from '../../components/LessonActions'
import { Alert, Badge, Button, Empty, Modal, PageHeader, Skeleton, buttonClass, useToast } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { addDays, formatDayTime, formatLongDate, formatPhone, formatTime, puneDate, schoolNow } from '../../lib/format'
import { byStart, entries, lessonEntry, lessonStatus, palette, testEntry, testStatus, timeRange, type Entry } from './calendarEntries'
import { CalendarGrid } from './CalendarGrid'

const views = [
  { id: 'instructor', label: 'Instructors', icon: ChalkboardTeacher },
  { id: 'vehicle', label: 'Vehicles', icon: CarProfile },
  { id: 'agenda', label: 'Agenda', icon: ListDashes },
] as const

type View = typeof views[number]['id']
type Select = (entry: Entry) => void
const count = (n: number, label: string) => `${n} ${label}${n === 1 ? '' : 's'}`

export default function TodayPage() {
  const today = puneDate()
  const [date, setDate] = useState(today)
  const [view, setView] = useState<View>(() => window.matchMedia('(max-width: 639px)').matches ? 'agenda' : 'instructor')
  const [selected, setSelected] = useState<Entry | null>(null)
  const schedule = useLoad(() => getSchoolDay(date), [date])
  const queue = useLoad(getRescheduleQueue, [date])
  const day = schedule.data?.date === date ? schedule.data : null
  const events = day ? entries(day) : []
  const flagged = queue.data ? [
    ...queue.data.lessons.map(l => lessonEntry(l, l.learnerPhone)), ...queue.data.tests.map(testEntry),
  ].sort(byStart) : []

  function openBooking(entry: Entry) {
    // Queue records include the contact number excluded from the calendar feed.
    setSelected(entry.type === 'flagged' ? flagged.find(item => item.key === entry.key) ?? entry : entry)
  }

  function refresh() {
    schedule.reload()
    queue.reload()
  }

  return (
    <>
      <PageHeader
        title="Day schedule"
        description={formatLongDate(date)}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setDate(today)} disabled={today === date}>Today</Button>
            <div className="flex items-center rounded-[0.625rem] bg-white shadow-xs ring-1 ring-gray-300 ring-inset">
              <Button variant="ghost" size="sm" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))} disabled={date <= '0001-01-01'}><CaretLeft weight="bold" aria-hidden /></Button>
              <input type="date" aria-label="Schedule date" min="0001-01-01" max="9999-12-31" value={date}
                onChange={e => e.target.value && e.target.validity.valid && setDate(e.target.value)}
                className="h-9 w-[8.25rem] text-sm font-semibold tabular-nums max-[355px]:w-28" />
              <Button variant="ghost" size="sm" aria-label="Next day" onClick={() => setDate(addDays(date, 1))} disabled={date >= '9999-12-31'}><CaretRight weight="bold" aria-hidden /></Button>
            </div>
            <Button variant="secondary" size="sm" aria-label="Refresh schedule" onClick={refresh} disabled={schedule.loading || queue.loading}>
              <ArrowClockwise className={`size-[18px] ${schedule.loading ? 'animate-spin' : ''}`} aria-hidden />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </>
        }
      />

      {queue.error ? (
        <Alert tone="warning" title="Could not load the reschedule queue" className="mb-5">{queue.error}</Alert>
      ) : flagged.length > 0 && (
        <details className="mb-5 overflow-hidden rounded-xl bg-orange-50 text-orange-950 ring-1 ring-orange-200">
          <summary className="cursor-pointer px-4 py-3 font-semibold">
            {flagged.length} {flagged.length === 1 ? 'booking needs' : 'bookings need'} a new time
            <span className="ml-2 text-sm font-medium">All dates</span>
          </summary>
          <Agenda events={flagged} onSelect={openBooking} queue />
        </details>
      )}

      <section aria-label="Day schedule" className="overflow-hidden rounded-2xl bg-white shadow-surface ring-1 ring-gray-200">
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-b border-gray-200 px-4 py-4 sm:px-5">
          <div role="group" aria-label="Schedule view" className="grid w-full grid-cols-3 rounded-xl bg-gray-100 p-1 sm:flex sm:w-auto">
            {views.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}
                className="flex h-10 items-center justify-center gap-2 rounded-lg px-1 text-sm font-semibold text-gray-600 transition hover:text-gray-900 aria-pressed:bg-white aria-pressed:text-brand-700 aria-pressed:shadow-sm sm:px-4 sm:text-[15px]">
                <Icon className="hidden size-5 sm:block" weight="duotone" aria-hidden />{label}
              </button>
            ))}
          </div>
          {day && <p className="text-sm font-medium text-gray-600 tabular-nums" aria-live="polite">
            {count(events.filter(event => event.lesson).length, 'lesson')} · {count(day.tests.length, 'test')} · {count(day.absences.length + day.unavailability.length, 'block')}
          </p>}
        </div>

        {schedule.error ? (
          <Alert tone="danger" className="m-5" title="Could not load the schedule">
            <p>{schedule.error}</p><Button variant="secondary" size="sm" onClick={refresh} className="mt-3">Try again</Button>
          </Alert>
        ) : !day || schedule.loading ? (
          <div className="space-y-3 p-5" role="status" aria-label="Loading schedule">
            {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
          </div>
        ) : view === 'agenda' ? (
          events.length ? <Agenda date={date} events={events} onSelect={openBooking} /> : (
            <Empty icon={CalendarBlank} title="Nothing scheduled">No lessons, tests or unavailable times on this date.</Empty>
          )
        ) : (
          <CalendarGrid key={date + view} day={day} events={events} view={view} onSelect={openBooking} />
        )}
      </section>
      {selected && <BookingDetails event={selected} onClose={() => setSelected(null)} onSaved={() => { setSelected(null); refresh() }} />}
    </>
  )
}

function Agenda({ events, onSelect, queue = false, date = puneDate() }: { events: Entry[]; onSelect: Select; queue?: boolean; date?: string }) {
  const when = (stamp: string) => queue || puneDate(stamp) !== date ? formatDayTime(stamp) : formatTime(stamp)
  return (
    <ul className="divide-y divide-gray-100 bg-white">
      {events.map(event => (
        <li key={event.key}>
          <button type="button" className="flex w-full items-center gap-3.5 px-4 py-4 text-left text-gray-900 transition-colors hover:bg-gray-50 sm:px-5" onClick={() => onSelect(event)}>
            <span className="w-19 shrink-0 text-sm tabular-nums sm:w-38">
              <span className="block font-semibold">{when(event.startsAt)}</span>
              {!queue && <span className="text-gray-600">{event.endsAt ? when(event.endsAt) : 'Ongoing'}</span>}
            </span>
            <span className={`min-w-0 flex-1 border-l-[3px] pl-3 ${palette[event.type].color} bg-transparent!`}>
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold wrap-anywhere">{event.name}</span>
                <span className="text-sm">{event.label}</span>
                {!queue && event.type === 'flagged' && <Badge tone="warning">Needs a new time</Badge>}
                {event.lesson && event.lesson.status !== 'booked' && <Badge>{lessonStatus[event.lesson.status]}</Badge>}
                {event.test && event.test.outcome !== 'scheduled' && <Badge>{testStatus[event.test.outcome]}</Badge>}
              </span>
              <span className="mt-0.5 block truncate text-sm text-gray-600">{event.detail}</span>
            </span>
            <CaretRight aria-hidden className="size-4 shrink-0 text-gray-500" />
          </button>
        </li>
      ))}
    </ul>
  )
}

function BookingDetails({ event, onClose, onSaved }: { event: Entry; onClose: () => void; onSaved: () => void }) {
  const { lesson, test, phone } = event
  const [action, setAction] = useState<'move' | 'cancel' | 'no-show' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const toast = useToast()

  if (lesson && (action === 'move' || action === 'cancel')) {
    return <LessonActions lesson={lesson} action={action} onClose={onClose} onSaved={onSaved} />
  }

  async function noShow() {
    if (!lesson || busy) return
    setBusy(true)
    setError(null)
    try {
      await markNoShow(lesson.id)
      toast.success('Missed lesson recorded')
      onSaved()
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  return (
    <Modal open onClose={onClose} title={event.label} footer={
      action === 'no-show' ? (
        <>
          <Button variant="secondary" onClick={() => setAction(null)} disabled={busy}>Back</Button>
          <Button variant="danger" loading={busy} onClick={noShow}>Confirm no-show</Button>
        </>
      ) : lesson?.status === 'booked' ? (
        <>
          {!lesson.needsReschedule && Date.parse(lesson.startsAt) <= schoolNow().getTime() && (
            <Button variant="ghost" onClick={() => setAction('no-show')}>Did not come</Button>
          )}
          <Button variant="secondary" onClick={() => setAction('cancel')}>Cancel lesson</Button>
          <Button onClick={() => setAction('move')}>Move lesson</Button>
        </>
      ) : null
    }>
      <div className="space-y-4">
        <div>
          <p className="text-xl font-semibold wrap-anywhere text-gray-950">{event.name}</p>
          <p className="mt-1 tabular-nums text-gray-700">{timeRange(event)}</p>
          {event.detail && <p className="mt-1 wrap-anywhere text-gray-700">{event.detail}</p>}
        </div>
        {lesson?.pickup && <p className="wrap-anywhere">Pick-up · {lesson.pickupAddress}</p>}
        {event.type === 'flagged' ? (
          <Alert tone="warning" title="Needs a new time">This booking could not be reassigned.</Alert>
        ) : lesson ? <Badge>{lessonStatus[lesson.status]}</Badge> : test ? <Badge>{testStatus[test.outcome]}</Badge> : null}
        <div className="flex flex-wrap items-center gap-4 text-sm">
          {phone && <a href={`tel:${phone}`} className="inline-flex items-center gap-2 font-semibold text-brand-700 hover:underline"><Phone aria-hidden /> {formatPhone(phone)}</a>}
          {lesson ? (
            <Link to={`/office/learners/${lesson.learnerId}`} className="font-semibold text-brand-700 hover:underline">View learner</Link>
          ) : test ? (
            <Link to={`/office/licences?learnerId=${test.learnerId}`} className={buttonClass('secondary', 'sm')}>Manage test</Link>
          ) : event.instructorId ? (
            <Link to="/office/instructors" className={buttonClass('secondary', 'sm')}>View instructors</Link>
          ) : (
            <Link to={`/office/fleet/${event.vehicleId}`} className={buttonClass('secondary', 'sm')}>View vehicle</Link>
          )}
        </div>
        {action === 'no-show' && <Alert tone="warning" title="Did not come?">
          {lesson?.kind === 'trial' ? 'This trial will be marked as missed.' : 'This will count as a lesson on the course.'}
        </Alert>}
        {error && <Alert tone="danger">{error}</Alert>}
      </div>
    </Modal>
  )
}
