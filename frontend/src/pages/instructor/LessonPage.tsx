import { ArrowLeft, Check, ClipboardText, UserMinus } from '@phosphor-icons/react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useParams } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { completeLesson, getInstructorLesson, getLessonSkills, markNoShow, recordSession, type Completion, type Session } from '../../api/instructor'
import { useAuth } from '../../auth/context'
import { ProgressCard } from '../../components/ProgressCard'
import { Alert, Button, Card, Modal, PageHeader, SelectField, Skeleton, TextAreaField, TextField, useToast } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { formatDayTime, formatTime, puneDate, schoolNow } from '../../lib/format'
import { applyServerErrors } from '../../lib/forms'
import type { Lesson } from '../../types'
import { LessonBadge } from './LessonBadge'

function SessionForm({ enrolmentId, onClose }: { enrolmentId: number; onClose: () => void }) {
  const toast = useToast()
  const [error, setErrorMessage] = useState('')
  const today = puneDate()
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<Session>({
    defaultValues: { attendedOn: today, kind: 'simulator' },
  })

  async function save(input: Session) {
    setErrorMessage('')
    try {
      await recordSession(enrolmentId, input)
      toast.success('Course session recorded')
      onClose()
    } catch (cause) {
      if (!applyServerErrors(cause, setError)) setErrorMessage(errorMessage(cause))
    }
  }

  return (
    <Modal open title="Record course session" onClose={onClose}>
      <form className="grid gap-4 pt-1" noValidate onSubmit={handleSubmit(save)}>
        <SelectField label="Session type" error={errors.kind?.message} {...register('kind', { required: 'Choose a session type' })}>
          <option value="simulator">Simulator</option>
          <option value="theory">Theory</option>
          <option value="road_signs">Road signs</option>
        </SelectField>
        <TextField
          label="Attended on"
          type="date"
          max={today}
          error={errors.attendedOn?.message}
          {...register('attendedOn', { required: 'Choose the attendance date', validate: date => date <= today || 'Choose today or an earlier date' })}
        />
        {error && <Alert tone="danger">{error}</Alert>}
        <Button type="submit" loading={isSubmitting}>Save session</Button>
      </form>
    </Modal>
  )
}

const levels = ['Needs practice', 'Getting there', 'Confident']

function LessonForm({ lesson, onSaved }: { lesson: Lesson; onSaved: () => void }) {
  const toast = useToast()
  const skills = useLoad(() => getLessonSkills(lesson), [lesson.vehicleId, lesson.vehicleType])
  const [error, setErrorMessage] = useState('')
  const [confirmAbsent, setConfirmAbsent] = useState(false)
  const [savingAbsence, setSavingAbsence] = useState(false)
  const { register, handleSubmit, setError, watch, setValue, formState: { errors, isSubmitting } } = useForm<Completion>({
    defaultValues: {
      actualMinutes: (Date.parse(lesson.endsAt) - Date.parse(lesson.startsAt)) / 60000,
      note: '',
      ratings: [],
    },
  })
  const ratings = watch('ratings')
  function rate(skillId: number, rating: number) {
    const remaining = ratings.filter(item => item.skillId !== skillId)
    const clear = ratings.some(item => item.skillId === skillId && item.rating === rating)
    setValue('ratings', clear ? remaining : [...remaining, { skillId, rating }])
  }

  async function save(input: Completion) {
    setErrorMessage('')
    try {
      await completeLesson(lesson.id, { ...input, note: input.note.trim() })
      toast.success('Lesson completed')
      onSaved()
    } catch (cause) {
      if (!applyServerErrors(cause, setError, field => field.startsWith('ratings') ? 'ratings' : field)) {
        setErrorMessage(errorMessage(cause))
      }
    }
  }

  async function absent() {
    setSavingAbsence(true)
    setErrorMessage('')
    try {
      await markNoShow(lesson.id)
      toast.success('Marked as absent')
      onSaved()
    } catch (cause) {
      setErrorMessage(errorMessage(cause))
    } finally {
      setSavingAbsence(false)
      setConfirmAbsent(false)
    }
  }

  return (
    <Card>
      <h2 className="mb-5 text-xl font-bold text-gray-950">Lesson record</h2>
      <form onSubmit={handleSubmit(save)} noValidate>
        <fieldset disabled={savingAbsence || isSubmitting} className="grid min-w-0 gap-5">
          <TextField
            label="Minutes taught"
            type="number"
            inputMode="numeric"
            min={0}
            max={240}
            error={errors.actualMinutes?.message}
            {...register('actualMinutes', {
              valueAsNumber: true,
              validate: value => (Number.isInteger(value) && value >= 0 && value <= 240) || 'Enter whole minutes from 0 to 240',
            })}
          />
          <div>
            <h3 className="text-base font-semibold text-gray-950">Skills practised</h3>
            <p className="mt-1 mb-3 text-sm text-gray-600">Rate only the skills covered today. Tap a rating again to clear it.</p>
            {skills.loading ? <Skeleton className="h-32 rounded-lg" /> : skills.error ? (
              <Alert tone="danger">
                <p>{skills.error}</p>
                <Button variant="secondary" size="sm" className="mt-2" onClick={skills.reload}>Retry skills</Button>
              </Alert>
            ) : !skills.data?.length ? <p className="text-sm text-gray-600">No skills listed for this vehicle.</p> : (
              <div className="space-y-4">
                {skills.data.map(skill => (
                  <fieldset key={skill.id} className="min-w-0">
                    <legend className="mb-2 text-[15px] font-semibold text-gray-800">{skill.name}</legend>
                    <div className="grid grid-cols-3 gap-2">
                      {levels.map((label, index) => {
                        const rating = index + 1
                        const selected = ratings.some(item => item.skillId === skill.id && item.rating === rating)
                        return (
                          <button
                            key={rating}
                            type="button"
                            aria-label={`${skill.name}, ${rating} of 3, ${label}`}
                            aria-pressed={selected}
                            onClick={() => rate(skill.id, rating)}
                            className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 text-xs leading-tight font-medium text-gray-700 ring-1 ring-gray-200 ring-inset transition-colors hover:bg-brand-50 aria-pressed:bg-brand-600 aria-pressed:text-white aria-pressed:ring-brand-600 sm:text-sm"
                          >
                            <span className="text-lg leading-none font-bold">{rating}</span>
                            {label}
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>
                ))}
              </div>
            )}
            {errors.ratings?.message && <p role="alert" className="mt-2 text-sm text-red-700">{errors.ratings.message}</p>}
          </div>
          <TextAreaField
            label="Lesson note (optional)"
            placeholder="What went well? What should the next instructor cover?"
            error={errors.note?.message}
            {...register('note')}
          />
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="grid gap-2 sm:grid-cols-2">
            <Button type="submit" loading={isSubmitting} disabled={skills.loading || !!skills.error}><Check size={18} weight="bold" aria-hidden /> Complete lesson</Button>
            <Button variant="secondary" onClick={() => setConfirmAbsent(true)}><UserMinus size={18} aria-hidden /> Did not come</Button>
          </div>
        </fieldset>
      </form>
      {confirmAbsent && (
        <Modal
          open
          title="Mark as absent?"
          onClose={() => setConfirmAbsent(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setConfirmAbsent(false)} disabled={savingAbsence}>Cancel</Button>
              <Button variant="danger" onClick={absent} loading={savingAbsence}>Confirm absence</Button>
            </>
          }
        >
          <p className="wrap-anywhere">{lesson.learnerName} will be marked absent. {lesson.kind === 'course' && 'This counts as a course lesson. '}No teaching minutes will be recorded.</p>
        </Modal>
      )}
    </Card>
  )
}

function LessonRecord({ lesson, reload }: { lesson: Lesson; reload: () => void }) {
  const [sessionOpen, setSessionOpen] = useState(false)
  const [started, setStarted] = useState(() => Date.parse(lesson.startsAt) <= schoolNow().getTime())
  useEffect(() => {
    if (started) return
    const timer = setInterval(() => setStarted(Date.parse(lesson.startsAt) <= schoolNow().getTime()), 5_000)
    return () => clearInterval(timer)
  }, [lesson.startsAt, started])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [lesson.status])

  return (
    <>
      <PageHeader
        title={lesson.learnerName}
        description={`${formatDayTime(lesson.startsAt)} – ${formatTime(lesson.endsAt)} · ${lesson.vehicleLabel}`}
        actions={<LessonBadge lesson={lesson} />}
      />
      <div className="space-y-5">
        <ProgressCard key={lesson.status} learnerId={lesson.learnerId} compact />
        {lesson.status === 'booked' && (
          lesson.needsReschedule ? <Alert tone="warning">The office needs to reschedule this lesson before you can record it.</Alert> :
          !started ? <Alert>Attendance and ratings open {formatDayTime(lesson.startsAt)}.</Alert> :
          <LessonForm lesson={lesson} onSaved={reload} />
        )}
        {lesson.enrolmentId && (
          <>
            <Button variant="secondary" block onClick={() => setSessionOpen(true)}><ClipboardText size={20} aria-hidden /> Record course session</Button>
            {sessionOpen && <SessionForm enrolmentId={lesson.enrolmentId} onClose={() => setSessionOpen(false)} />}
          </>
        )}
      </div>
    </>
  )
}

export default function LessonPage() {
  const { user } = useAuth()
  const { id } = useParams()
  const date = (useLocation().state as { date?: string } | null)?.date
  const instructor = user?.instructorId
  const { data, loading, error, reload } = useLoad(() => getInstructorLesson(instructor, Number(id), date), [instructor, id, date])

  return (
    <div className="wrap-anywhere">
      <Link to={date ? `/instructor?date=${date}` : '/instructor'} className="mb-2 inline-flex min-h-11 items-center gap-2 rounded-lg font-semibold text-brand-700 hover:underline">
        <ArrowLeft size={18} aria-hidden /> Back to my day
      </Link>
      {loading ? <Skeleton className="h-72 rounded-xl" /> : error ? (
        <Alert tone="danger">
          <p>{error}</p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={reload}>Try again</Button>
        </Alert>
      ) : !data ? <Alert tone="warning">This lesson is no longer on your schedule.</Alert> : (
        <LessonRecord key={data.id} lesson={data} reload={reload} />
      )}
    </div>
  )
}
