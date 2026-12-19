import { CalendarBlank, CalendarMinus, FirstAidKit, PencilSimple, Phone, Plus, Sun, SunHorizon, UsersThree } from '@phosphor-icons/react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { getCalendar, type CalendarDay } from '../../api/calendar'
import { errorMessage } from '../../api/client'
import { getSettings } from '../../api/lookups'
import {
  listInstructors, removeAbsence, reportAbsence, shiftHours,
  type AbsenceReport, type Instructor,
} from '../../api/shifts'
import { useAuth } from '../../auth/context'
import { Alert, Badge, Button, ChoiceField, Empty, Modal, PageHeader, Sheet, Skeleton, TextField, useToast } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { formatDayTime, formatPaise, formatPhone, formatTime, initials, puneDate } from '../../lib/format'
import { applyServerErrors } from '../../lib/forms'
import InstructorForm from './InstructorForm'

type Absence = CalendarDay['absences'][number]
type Hours = ReturnType<typeof shiftHours>
type Panel =
  | { kind: 'edit'; instructor?: Instructor }
  | { kind: 'record'; instructor: Instructor }
  | { kind: 'remove'; instructor: Instructor; absence: Absence }
  | { kind: 'report'; instructor: Instructor; report: AbsenceReport }

function absenceTime(absence: Absence) {
  const { startsAt, endsAt } = absence
  if (!endsAt) return formatDayTime(startsAt)
  return puneDate(startsAt) === puneDate(endsAt)
    ? `${formatTime(startsAt)} – ${formatTime(endsAt)}`
    : `${formatDayTime(startsAt)} – ${formatDayTime(endsAt)}`
}

type AbsenceFields = { reason: 'Sick' | 'Leave'; startsAt: string; endsAt: string }

function RecordAbsence({ instructor, hours, date, onClose, onSaved }: {
  instructor: Instructor
  hours: Hours
  date: string
  onClose: () => void
  onSaved: (report: AbsenceReport) => void
}) {
  const [problem, setProblem] = useState('')
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<AbsenceFields>({
    defaultValues: {
      reason: 'Sick',
      startsAt: `${date}T${instructor.worksMorning ? hours.morning.start : hours.evening.start}`,
      endsAt: `${date}T${instructor.worksEvening ? hours.evening.end : hours.morning.end}`,
    },
  })

  async function submit(values: AbsenceFields) {
    setProblem('')
    try {
      onSaved(await reportAbsence(instructor.id, {
        reason: values.reason, startsAt: `${values.startsAt}:00+05:30`, endsAt: `${values.endsAt}:00+05:30`,
      }))
    } catch (error) {
      if (!applyServerErrors(error, setError)) setProblem(errorMessage(error))
    }
  }

  return (
    <Sheet open title="Mark absence" description={instructor.fullName} onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancel</Button>
          <Button form="absence" type="submit" loading={isSubmitting}>Save absence</Button>
        </>
      }
    >
      <form id="absence" onSubmit={handleSubmit(submit)} noValidate className="space-y-5">
        {problem && <Alert tone="danger">{problem}</Alert>}
        <ChoiceField label="Reason" input={register('reason')} error={errors.reason?.message} choices={[
          { value: 'Sick', label: 'Sick', icon: FirstAidKit },
          { value: 'Leave', label: 'On leave', icon: CalendarBlank },
        ]} />
        <TextField label="Starts at" type="datetime-local" error={errors.startsAt?.message}
          {...register('startsAt', { required: 'Choose the start of the absence', deps: 'endsAt' })} />
        <TextField label="Ends at" type="datetime-local" hint="All dates and times are in Pune." error={errors.endsAt?.message}
          {...register('endsAt', {
            required: 'Choose the end of the absence',
            validate: (end, fields) => end > fields.startsAt || 'Choose an end time after the start.',
          })} />
        <Alert title="What happens to booked lessons?">
          The school will assign a substitute where possible. You’ll see which learners need a new time.
        </Alert>
      </form>
    </Sheet>
  )
}

function AbsenceSummary({ instructor, report, onClose }: { instructor: Instructor; report: AbsenceReport; onClose: () => void }) {
  const { moved, needsReschedule, absence } = report
  return (
    <Sheet open title="Absence saved" description={instructor.fullName} onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
      <div className="space-y-6">
        <p className="text-gray-700">{absence.reason} · {formatDayTime(absence.startsAt)} – {formatDayTime(absence.endsAt)}</p>
        {[
          { title: 'Needs a new time', rows: needsReschedule, empty: 'No learners need a new time.' },
          { title: 'Moved to a substitute', rows: moved, empty: 'No lessons moved.' },
        ].map(({ title, rows, empty }) => (
          <section key={title}>
            <h3 className="mb-2 flex items-center gap-2 text-lg font-semibold text-gray-950">
              {title} <Badge tone={rows.length && rows === needsReschedule ? 'warning' : 'neutral'}>{rows.length}</Badge>
            </h3>
            {rows.length === 0 ? <p className="text-sm text-gray-600">{empty}</p> : (
              <ul className="divide-y divide-gray-200 rounded-xl bg-gray-50 px-4">
                {rows.map(row => (
                  <li key={row.lessonId} className="py-3.5 text-[15px] wrap-anywhere">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{row.learnerName}</span>
                      <a href={`tel:${row.learnerPhone}`} className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline">
                        <Phone size={16} aria-hidden />{formatPhone(row.learnerPhone)}
                      </a>
                    </div>
                    <p className="mt-1 text-gray-700">{formatDayTime(row.startsAt)}</p>
                    <p className="mt-1 text-gray-600">{'reason' in row ? row.reason : `${row.from} → ${row.to}`}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
        {!!needsReschedule.length && <Link to="/office" className="inline-block font-semibold text-brand-700 hover:underline">Open the timetable</Link>}
      </div>
    </Sheet>
  )
}

function RemoveAbsence({ instructor, absence, onClose, onSaved }: {
  instructor: Instructor; absence: Absence; onClose: () => void; onSaved: () => void
}) {
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const toast = useToast()
  async function remove() {
    setSaving(true)
    try {
      await removeAbsence(instructor.id, absence.id)
      toast.success('Absence removed')
      onSaved()
    } catch (cause) {
      setSaving(false)
      setError(errorMessage(cause))
    }
  }
  return (
    <Modal open title="Remove this absence?" onClose={onClose} footer={
      <>
        <Button variant="secondary" onClick={onClose} disabled={saving}>Keep absence</Button>
        <Button variant="danger" loading={saving} onClick={remove}>Remove absence</Button>
      </>
    }>
      {error && <Alert className="mb-3" tone="danger">{error}</Alert>}
      <p className="font-semibold">{instructor.fullName} · {absence.reason || 'Absent'}</p>
      <p>{formatDayTime(absence.startsAt)} {absence.endsAt && `– ${formatDayTime(absence.endsAt)}`}</p>
      <p className="mt-3 text-gray-600">Lessons already moved will stay with their substitute.</p>
    </Modal>
  )
}

export default function InstructorsPage() {
  const owner = useAuth().user?.role === 'owner'
  const [date, setDate] = useState(puneDate)
  const [panel, setPanel] = useState<Panel | null>(null)
  const staff = useLoad(() => listInstructors(owner), [owner])
  const settings = useLoad(getSettings, [])
  const day = useLoad(() => getCalendar(date), [date])
  const hours = shiftHours(settings.data ?? {})
  const absences = day.data?.absences ?? []
  const rows = staff.data ?? []
  const error = staff.error || day.error || settings.error
  const close = () => setPanel(null)
  const reload = () => {
    close()
    staff.reload()
    day.reload()
  }
  const columns = owner
    ? '@3xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_5.5rem_13.5rem]'
    : '@3xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_9rem]'

  return (
    <>
      <PageHeader title="Instructors" actions={
        owner && <Button onClick={() => setPanel({ kind: 'edit' })}><Plus weight="bold" size={18} aria-hidden />Add instructor</Button>
      } />
      <section className="@container rounded-2xl bg-white shadow-surface ring-1 ring-gray-200">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 p-4 @lg:px-5">
          <div className="flex flex-wrap gap-5 @xl:gap-8">
            {[
              { title: 'Morning', icon: Sun, hours: hours.morning },
              { title: 'Evening', icon: SunHorizon, hours: hours.evening },
            ].map(({ title, icon: Icon, hours: shift }) => (
              <div key={title} className="flex items-center gap-2">
                <Icon size={24} weight="duotone" className="text-brand-600" aria-hidden />
                <div>
                  <p className="font-semibold">{title}</p>
                  <p className="text-sm text-gray-600 tabular-nums">{shift.start} – {shift.end}</p>
                </div>
              </div>
            ))}
          </div>
          <label className="flex flex-wrap items-center gap-3 text-sm font-medium text-gray-700">
            Absences on
            <input type="date" value={date} onChange={e => e.target.value && setDate(e.target.value)}
              className="h-11 rounded-lg bg-gray-50 px-3 text-[15px] font-semibold text-gray-900 ring-1 ring-gray-200 ring-inset" />
          </label>
        </div>
        {error ? (
          <Alert tone="danger" className="m-4" title="Could not load the roster">
            {error}
            <Button size="sm" variant="secondary" className="mt-2 block" onClick={() => { reload(); settings.reload() }}>Try again</Button>
          </Alert>
        ) : staff.loading || day.loading || settings.loading ? (
          <div aria-label="Loading instructors" role="status" className="space-y-4 p-5">
            {[1, 2, 3, 4].map(n => <Skeleton key={n} className="h-12 rounded-lg" />)}
          </div>
        ) : !rows.length ? (
          <Empty title="No instructors yet" icon={UsersThree}>{owner ? 'Add an instructor to set their regular shifts.' : 'The owner can add instructors.'}</Empty>
        ) : (
          <>
            <div className={`hidden gap-4 border-b border-gray-200 bg-gray-50 px-5 py-3 text-sm font-semibold text-gray-600 @3xl:grid ${columns}`} aria-hidden>
              <span>Instructor</span><span>Regular shifts</span>{owner && <span>Hourly rate</span>}<span className="text-right">Actions</span>
            </div>
            <ul className="divide-y divide-gray-200">
              {rows.map(instructor => {
                const periods = absences.filter(item => item.instructorId === instructor.id)
                const inactive = instructor.isActive === false
                const shifts = [instructor.worksMorning && 'Morning', instructor.worksEvening && 'Evening'].filter(Boolean).join(' + ')
                return (
                  <li key={instructor.id} className="p-4 wrap-anywhere transition-colors last:rounded-b-2xl hover:bg-gray-50/60 @3xl:px-5">
                    <div className={`grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 ${columns}`}>
                      <div className="col-span-full flex items-center gap-3 @3xl:col-span-1">
                        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700" aria-hidden>
                          {initials(instructor.fullName)}
                        </span>
                        <div>
                          <p className="font-semibold text-gray-950">{instructor.fullName}</p>
                          {inactive ? <Badge>Inactive</Badge> : instructor.absentNow && <Badge tone="warning">Absent now</Badge>}
                        </div>
                      </div>
                      <p className="text-[15px] font-medium text-gray-700">{shifts}</p>
                      {owner && <p className="text-[15px] font-medium tabular-nums">
                        {instructor.hourlyRatePaise == null ? '—' : formatPaise(instructor.hourlyRatePaise)}
                        <span className="text-gray-600 @3xl:hidden"> / hour</span>
                      </p>}
                      <div className="col-span-full flex flex-wrap items-center gap-2 @3xl:col-span-1 @3xl:justify-end">
                        {!inactive && <Button variant="secondary" size="sm" className="min-h-11 @3xl:min-h-9" onClick={() => setPanel({ kind: 'record', instructor })}>
                          <CalendarMinus size={17} aria-hidden />Mark absence
                        </Button>}
                        {owner && <Button variant="ghost" size="sm" className="min-h-11 @3xl:min-h-9" onClick={() => setPanel({ kind: 'edit', instructor })}>
                          <PencilSimple size={17} aria-hidden />Edit
                        </Button>}
                      </div>
                    </div>
                    {periods.map(absence => (
                      <div key={absence.id} className="mt-3 flex flex-wrap items-center justify-between gap-1 rounded-lg bg-amber-50 py-1 pr-1 pl-3 text-sm text-amber-950">
                        <p><strong>{absence.reason || 'Absent'}</strong> · {absenceTime(absence)}</p>
                        <Button variant="ghost" size="sm" onClick={() => setPanel({ kind: 'remove', absence, instructor })}>Remove</Button>
                      </div>
                    ))}
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </section>
      {owner && panel?.kind === 'edit' && <InstructorForm instructor={panel.instructor} onClose={close} onSaved={reload} />}
      {panel?.kind === 'record' && <RecordAbsence instructor={panel.instructor} date={date} hours={hours} onClose={close}
        onSaved={report => {
          setPanel({ kind: 'report', instructor: panel.instructor, report })
          const start = puneDate(report.absence.startsAt)
          if (start === date) day.reload()
          else setDate(start)
          staff.reload()
        }} />}
      {panel?.kind === 'report' && <AbsenceSummary instructor={panel.instructor} report={panel.report} onClose={close} />}
      {panel?.kind === 'remove' && <RemoveAbsence instructor={panel.instructor} absence={panel.absence} onClose={close} onSaved={reload} />}
    </>
  )
}
