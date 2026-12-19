import { CheckCircle } from '@phosphor-icons/react'
import { useState } from 'react'
import { apiError, errorMessage } from '../api/client'
import { getEnrolmentForm } from '../api/documents'
import type { LearnerCourse } from '../api/learners'
import { bookLesson, cancelLesson, lateCancellation, moveLesson } from '../api/lessons'
import { availabilityFor, slotConflict, type SlotConflict } from '../api/scheduling'
import { getSettings } from '../api/lookups'
import { useAuth } from '../auth/context'
import { useLoad } from '../hooks/useLoad'
import { addDays, formatDayTime, formatPaise, puneDate } from '../lib/format'
import type { Lesson } from '../types'
import { SlotPicker } from './SlotPicker'
import { Alert, Button, CheckboxField, Modal, SelectField, Sheet, useToast } from './ui'

interface Callbacks {
  onClose: () => void
  onSaved: () => void
}

interface Existing extends Callbacks {
  lesson: Lesson
  action: 'move' | 'cancel'
}

/** Shared by the office calendar and the learner's own lesson list. */
export function LessonActions({ action, lesson, ...callbacks }: Existing) {
  const learner = useAuth().user?.role === 'learner'
  if (action === 'cancel') return <CancelLesson lesson={lesson} learner={learner} {...callbacks} />
  return <PickTime lesson={lesson} learner={learner} {...callbacks} />
}

function CancelLesson({ lesson, learner, onClose, onSaved }: Callbacks & { lesson: Lesson; learner: boolean }) {
  const toast = useToast()
  const settings = useLoad(getSettings, [])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const hours = Number(settings.data?.late_cancel_hours ?? 3)
  const late = learner && lateCancellation(lesson, hours)
  const exempt = !learner || lesson.needsReschedule

  async function cancel() {
    if (busy) return
    if (!exempt && !late && lateCancellation(lesson, hours)) {
      setError('The cancellation deadline just passed. Check the warning before continuing.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const { counted } = await cancelLesson(lesson.id, learner)
      toast.success(counted ? 'Late cancellation counted as a lesson' : 'Lesson cancelled')
      onSaved()
    } catch (cause) {
      setError(errorMessage(cause))
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      title="Cancel lesson?"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose}>Keep lesson</Button>
          <Button variant="danger" loading={busy} disabled={!exempt && settings.loading} onClick={cancel}>Cancel lesson</Button>
        </>
      }
    >
      <div className="space-y-4">
        <p>{formatDayTime(lesson.startsAt)} · {learner ? lesson.instructorName : lesson.learnerName}</p>
        {exempt ? (
          <p>This cancellation will not count against the course.</p>
        ) : settings.error ? (
          <Alert tone="warning">We couldn’t check the cancellation deadline. Late cancellations count as a lesson.</Alert>
        ) : late ? (
          <Alert tone="warning" title="Late cancellation">Cancelling now will use one of your lessons.</Alert>
        ) : (
          <p>Cancelling less than {hours} {hours === 1 ? 'hour' : 'hours'} before the start counts as a lesson.</p>
        )}
        {error && <Alert tone="danger">{error}</Alert>}
      </div>
    </Modal>
  )
}

export function BookLesson({ courses, ...callbacks }: Callbacks & { courses: LearnerCourse[] }) {
  const [course, setCourse] = useState(courses[0])
  return <PickTime key={course.enrolmentId} course={course} courses={courses} onCourse={setCourse} learner {...callbacks} />
}

type TimeProps = Callbacks & { learner: boolean } & (
  | { lesson: Lesson; course?: never; courses?: never; onCourse?: never }
  | { lesson?: never; course: LearnerCourse; courses: LearnerCourse[]; onCourse: (course: LearnerCourse) => void }
)

function PickTime({ lesson, course, courses, onCourse, learner, onSaved, onClose }: TimeProps) {
  const toast = useToast()
  const today = puneDate()
  const currentDay = lesson && puneDate(lesson.startsAt)
  const [date, setDate] = useState(currentDay && currentDay >= today ? currentDay : addDays(today, 1))
  const [selected, setSelected] = useState<string | null>(null)
  const [conflict, setConflict] = useState<SlotConflict | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [price, setPrice] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [pickup, setPickup] = useState<boolean>()
  const enrolment = useLoad(() => course ? getEnrolmentForm(course.enrolmentId) : Promise.resolve(null), [course?.enrolmentId])
  const request = lesson ? { lessonId: lesson.id } : { enrolmentId: course.enrolmentId, pickup }
  const availability = useLoad(() => availabilityFor(date, request), [date, course?.enrolmentId, pickup, lesson?.id])

  function select(nextDate: string, time: string | null) {
    setDate(nextDate)
    setSelected(time)
    setConflict(null)
    setPrice(null)
    setError(null)
  }

  async function confirm() {
    if (!selected || busy) return
    setBusy(true)
    setError(null)
    try {
      const result = lesson
        ? await moveLesson(lesson.id, selected, learner)
        : await bookLesson({ enrolmentId: course.enrolmentId, startsAt: selected, pickup, confirmExtra: price !== null })
      toast.success(`Lesson ${lesson ? 'moved to' : 'booked for'} ${formatDayTime(result.startsAt)}`)
      onSaved()
    } catch (cause) {
      const body = apiError(cause)
      const details = body?.details as { pricePaise?: number } | undefined
      const conflict = slotConflict(body)
      if (body?.code === 'EXTRA_LESSON_NEEDS_CONFIRMATION' && typeof details?.pricePaise === 'number') {
        setPrice(details.pricePaise)
      } else if (conflict) {
        setSelected(null)
        setPrice(null)
        setConflict(conflict)
        availability.reload()
      } else {
        setError(errorMessage(cause))
      }
    } finally {
      setBusy(false)
    }
  }

  const slots = availability.data?.date === date ? availability.data.slots : null
  const options = lesson && !lesson.needsReschedule && slots
    ? slots.filter(iso => Date.parse(iso) !== Date.parse(lesson.startsAt))
    : slots

  return (
    <Sheet
      open
      title={lesson ? 'Move lesson' : 'Book a lesson'}
      description={lesson ? `${learner ? 'Current time' : lesson.learnerName} · ${formatDayTime(lesson.startsAt)}` : undefined}
      onClose={onClose}
      footer={
        <>
          {error && <Alert tone="danger" className="w-full">{error}</Alert>}
          {price !== null && (
            <Alert tone="warning" title="Extra lesson" className="w-full">
              All included lessons are used or booked. Confirm to add {formatPaise(price)} to your bill.
            </Alert>
          )}
          <p aria-live="polite" className="mr-auto flex w-full items-center gap-2 text-[15px] font-semibold text-gray-900 sm:w-auto">
            {selected ? (
              <><CheckCircle className="size-5 text-brand-600" weight="fill" aria-hidden />{formatDayTime(selected)}</>
            ) : 'Choose a time'}
          </p>
          <Button variant="secondary" disabled={busy} onClick={onClose}>Back</Button>
          <Button disabled={!selected} loading={busy} onClick={confirm}>
            {price !== null ? `Book for ${formatPaise(price)}` : lesson ? 'Confirm move' : 'Confirm booking'}
          </Button>
        </>
      }
    >
      <fieldset disabled={busy} className="min-w-0 space-y-5">
        {course && (
          <div className="space-y-2">
            {courses.length > 1 ? (
              <SelectField label="Course" value={course.enrolmentId} onChange={(event) => onCourse(courses.find((row) => row.enrolmentId === Number(event.target.value))!)}>
                {courses.map((row) => <option key={row.enrolmentId} value={row.enrolmentId}>{row.name} · #{row.enrolmentId}</option>)}
              </SelectField>
            ) : <h3 className="text-lg font-semibold text-gray-950">{course.name}</h3>}
            <p className="text-sm text-gray-600">
              {availability.data && `${availability.data.minutes} min · `}
              {course.counts.bookable > 0 ? `${course.counts.bookable} available to book` : 'Extra lesson · confirm the price before booking'}
            </p>
            {enrolment.data?.wantsWomanInstructor && <p className="text-sm text-gray-600">Woman instructor requested</p>}
            {enrolment.data?.pickupAddress && (
              <CheckboxField
                label="Pick up from home"
                hint={enrolment.data.pickupAddress}
                checked={pickup ?? enrolment.data.wantsPickup}
                onChange={(event) => {
                  setPickup(event.target.checked)
                  select(date, null)
                }}
              />
            )}
            {enrolment.error && <Alert tone="warning">We couldn’t load your pick-up preferences. The school will use the details on file.</Alert>}
          </div>
        )}
        <SlotPicker
          date={date}
          onDateChange={(day) => select(day, null)}
          slots={options}
          loading={availability.loading}
          error={availability.error}
          selected={selected}
          onSelect={(iso) => select(puneDate(iso), iso)}
          conflict={conflict}
        />
      </fieldset>
    </Sheet>
  )
}
