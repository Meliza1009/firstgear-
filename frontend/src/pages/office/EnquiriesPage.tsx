import {
  Archive, CalendarDots, CarProfile, CaretDown, ChatsCircle, Clock, IdentificationBadge, Moped, PersonSimpleWalk,
  Phone, Plus, SteeringWheel, UserCheck, WhatsappLogo, XCircle, type Icon,
} from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { isOverdue, listEnquiries, updateEnquiry } from '../../api/enquiries'
import { getCourses } from '../../api/lookups'
import { Alert, Badge, Button, buttonClass, Menu, Modal, PageHeader, Skeleton, TextAreaField, TextField, useToast, type MenuItem } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { daysFromToday, formatPhone, formatPlainDate, initials, puneDate } from '../../lib/format'
import type { Course, Enquiry, EnquirySource, EnquiryStatus } from '../../types'
import { EnquirySheet } from './EnquirySheet'
import { TrialSheet } from './TrialSheet'

const TABS: { value: EnquiryStatus; label: string; icon: Icon; empty: string; hint: string }[] = [
  { value: 'open', label: 'Open', icon: ChatsCircle, empty: 'No open enquiries', hint: 'Add a call, walk-in or WhatsApp message and set a follow-up date.' },
  { value: 'trial_booked', label: 'Trial booked', icon: SteeringWheel, empty: 'No trials booked', hint: 'Book a trial from an open enquiry to see it here.' },
  { value: 'enrolled', label: 'Enrolled', icon: UserCheck, empty: 'No enrolments yet', hint: 'Enquiries move here when the learner enrols.' },
  { value: 'closed', label: 'Closed', icon: Archive, empty: 'No closed enquiries', hint: 'Enquiries you close stay on file here.' },
]

const SOURCE: Record<EnquirySource, { label: string; icon: Icon }> = {
  call: { label: 'Phone call', icon: Phone },
  walk_in: { label: 'Walk-in', icon: PersonSimpleWalk },
  whatsapp: { label: 'WhatsApp', icon: WhatsappLogo },
}

// Respond to the list width, since opening the desktop sidebar reduces the space available.
const GRID = 'gap-x-4 gap-y-3 px-4 @2xl:px-5'
const ACTIVE_COLUMNS = '@xs:grid-cols-[minmax(0,1fr)_auto] @2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_8rem_11.5rem] @5xl:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)_6.5rem_8rem_11.5rem]'
const ARCHIVE_COLUMNS = '@2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] @5xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_10rem]'

type RowDialog = { kind: 'trial' | 'followUp' | 'close'; enquiry: Enquiry }
type Dialog = { kind: 'new' } | RowDialog | null

function FollowUp({ date }: { date: string | null }) {
  if (!date) return <Badge tone="warning">No date set</Badge>
  const days = daysFromToday(date)
  const label = days < 0 ? `${-days} ${days === -1 ? 'day' : 'days'} late` : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`
  const tone = days < 0 ? 'danger' : days === 0 ? 'warning' : 'neutral'
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 @xs:flex-col @xs:items-end @2xl:items-start">
      <span className="sr-only">Follow-up</span>
      {days < 7 && (
        <Badge tone={tone}>
          {days <= 0 && <Clock className="size-3.5" weight="bold" aria-hidden />}
          {label}
        </Badge>
      )}
      <time dateTime={date} className="text-sm text-gray-600 tabular-nums">{formatPlainDate(date)}</time>
    </div>
  )
}

function RowsSkeleton() {
  return (
    <ul aria-label="Loading enquiries">
      {Array.from({ length: 4 }, (_, i) => (
        <li key={i} className="flex items-center gap-4 border-b border-gray-100 p-5 last:border-0">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-3.5 w-2/5" />
          </div>
          <Skeleton className="hidden h-5 w-1/4 @2xl:block" />
          <Skeleton className="h-9 w-20" />
        </li>
      ))}
    </ul>
  )
}

function EnquiryActions({ enquiry, onOpen }: { enquiry: Enquiry; onOpen: (dialog: RowDialog) => void }) {
  const navigate = useNavigate()
  const enrolPath = `/office/enrol/${enquiry.id}`
  const offerTrial = enquiry.status === 'open' && enquiry.wantsTrial
  const bookTrial = () => onOpen({ kind: 'trial', enquiry })
  const more: MenuItem[] = [
    { label: 'Change follow-up date', icon: CalendarDots, onSelect: () => onOpen({ kind: 'followUp', enquiry }) },
    { label: 'Close enquiry', icon: XCircle, tone: 'danger', onSelect: () => onOpen({ kind: 'close', enquiry }) },
  ]
  if (offerTrial) more.unshift({ label: 'Enrol', icon: IdentificationBadge, onSelect: () => navigate(enrolPath) })
  else if (enquiry.status === 'open') more.unshift({ label: 'Book trial', icon: SteeringWheel, onSelect: bookTrial })

  const action = 'inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-brand-50 px-2 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-100 active:bg-brand-200 @md:max-w-40 @2xl:min-h-9'
  return (
    <div className="flex items-center justify-end gap-2 @max-2xl:col-span-full">
      {offerTrial ? (
        <button type="button" onClick={bookTrial} className={action}>Book trial</button>
      ) : (
        <Link to={enrolPath} className={action}>Enrol</Link>
      )}
      <Menu
        label={`More actions for ${enquiry.learner.fullName}`}
        triggerClassName={`${buttonClass('ghost', 'sm')} min-h-11 @2xl:min-h-9`}
        trigger={<>More <CaretDown className="size-4" aria-hidden /></>}
        items={more}
      />
    </div>
  )
}

function EnquiryRow({ enquiry, course, onOpen }: { enquiry: Enquiry; course?: Course; onOpen: (dialog: RowDialog) => void }) {
  const { learner, vehicleType, source, enquirerName, wantsTrial, hasLearnerLicence, pickupAddress, notes, followUpOn, status } = enquiry
  const active = status === 'open' || status === 'trial_booked'
  const { icon: SourceIcon, label } = SOURCE[source]
  const VehicleIcon = vehicleType === 'car' ? CarProfile : Moped
  const vehicle = vehicleType === 'car' ? 'Car' : 'Scooter'
  const courseLabel = course?.vehicleType === null ? `${course.name} · ${vehicle}` : course?.name ?? vehicle
  const sourceLabel = (
    <span className="inline-flex items-center gap-1.5 text-sm text-gray-700">
      <SourceIcon className="size-[18px] shrink-0 text-gray-500" aria-hidden />
      {label}
    </span>
  )

  return (
    <li className={`grid items-center py-5 wrap-anywhere transition-colors last:rounded-b-2xl hover:bg-gray-50/70 ${GRID} ${active ? ACTIVE_COLUMNS : ARCHIVE_COLUMNS}`}>
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-bold text-brand-700 @2xl:hidden @4xl:grid" aria-hidden>
          {initials(learner.fullName)}
        </span>
        <div className="min-w-0">
          <Link to={`/office/learners/${learner.id}`} className="block text-base leading-snug font-semibold text-gray-950 hover:text-brand-700 hover:underline">{learner.fullName}</Link>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-gray-600 tabular-nums">
            <a href={`tel:${learner.phone}`} className="underline decoration-gray-300 underline-offset-2 hover:text-brand-700 hover:decoration-brand-600">
              {formatPhone(learner.phone)}
            </a>
            <span className="text-xs font-medium text-gray-500">{learner.learnerCode}</span>
          </div>
          {enquirerName && <p className="mt-1 text-sm text-gray-600">Asked by {enquirerName}</p>}
          <div className="mt-1.5 hidden @2xl:flex @5xl:hidden">{sourceLabel}</div>
        </div>
      </div>

      <div className="min-w-0 @max-2xl:col-span-full">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-[15px] font-semibold text-gray-900">
            <VehicleIcon className="size-5 shrink-0 text-brand-600" weight="duotone" aria-hidden />
            {courseLabel}
          </p>
          <div className="flex @2xl:hidden">{sourceLabel}</div>
        </div>
        {notes && <p className="mt-1 line-clamp-2 text-sm leading-snug text-gray-600" title={notes}>{notes}</p>}
        {(wantsTrial || hasLearnerLicence || pickupAddress) && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {wantsTrial && <Badge tone="info">Trial requested</Badge>}
            {hasLearnerLicence && <Badge>Has learner’s licence</Badge>}
            {pickupAddress && <Badge>Pick-up</Badge>}
          </div>
        )}
      </div>

      <div className="hidden @5xl:flex">{sourceLabel}</div>
      {active && (
        <>
          <div className="@xs:@max-2xl:col-start-2 @xs:@max-2xl:row-start-1 @xs:@max-2xl:self-start">
            <FollowUp date={followUpOn} />
          </div>
          <EnquiryActions enquiry={enquiry} onOpen={onOpen} />
        </>
      )}
    </li>
  )
}

export default function EnquiriesPage() {
  const toast = useToast()
  const [status, setStatus] = useState<EnquiryStatus>('open')
  const [dialog, setDialog] = useState<Dialog>(null)
  const enquiries = useLoad(() => listEnquiries(status), [status])
  const courses = useLoad(getCourses, [])
  const tab = TABS.find((t) => t.value === status)!
  const list = enquiries.data ?? []
  const active = status === 'open' || status === 'trial_booked'
  const overdue = active ? list.filter(isOverdue).length : 0
  const closeDialog = () => setDialog(null)
  const done = () => {
    setDialog(null)
    enquiries.reload()
  }

  const addButton = (
    <Button onClick={() => setDialog({ kind: 'new' })}>
      <Plus className="size-[18px]" weight="bold" aria-hidden />
      New enquiry
    </Button>
  )

  return (
    <>
      <PageHeader title="Enquiries" actions={addButton} />
      <section aria-label="Enquiries by status" className="@container rounded-2xl bg-white shadow-surface ring-1 ring-gray-200">
        <div className="flex flex-wrap items-center justify-between gap-x-4 border-b border-gray-200 px-3 @md:px-5">
          <div className="flex w-full justify-between @md:w-auto @md:gap-5 @4xl:gap-7" role="group" aria-label="Enquiry status">
            {TABS.map(({ value, label, icon: TabIcon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={status === value}
                onClick={() => setStatus(value)}
                className="flex h-14 items-center justify-center gap-2 border-b-[3px] border-transparent pt-[3px] text-sm font-semibold text-gray-600 transition-colors hover:text-brand-700 aria-pressed:border-brand-600 aria-pressed:text-brand-700 @md:h-16 @md:text-[15px]"
              >
                <TabIcon className="hidden size-5 @md:block" weight={status === value ? 'duotone' : 'regular'} aria-hidden />
                {label}
              </button>
            ))}
          </div>
          <div className="flex min-h-10 items-center gap-3 text-sm font-medium text-gray-600 tabular-nums" aria-live="polite">
            {enquiries.loading ? <span className="sr-only">Loading enquiries</span> : !enquiries.error && (
              <>
                <span>{list.length} {list.length === 1 ? 'enquiry' : 'enquiries'}</span>
                {overdue > 0 && <Badge tone="danger">{overdue} overdue</Badge>}
              </>
            )}
          </div>
        </div>

        {enquiries.error ? (
          <Alert tone="danger" title="Could not load the enquiries" className="m-4">
            <p>{enquiries.error}</p>
            <Button variant="secondary" size="sm" className="mt-2" onClick={enquiries.reload}>
              Try again
            </Button>
          </Alert>
        ) : enquiries.loading ? (
          <RowsSkeleton />
        ) : list.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <tab.icon className="mb-3 size-10 text-brand-600" weight="duotone" aria-hidden />
            <h2 className="font-display text-xl font-semibold text-gray-950">{tab.empty}</h2>
            <p className="mt-1.5 mb-5 max-w-sm text-[15px] text-gray-600">{tab.hint}</p>
            {status === 'open' && addButton}
          </div>
        ) : (
          <>
            <div className={`hidden items-center border-b border-gray-200 bg-gray-50 py-3 text-sm font-semibold text-gray-600 @2xl:grid ${GRID} ${active ? ACTIVE_COLUMNS : ARCHIVE_COLUMNS}`} aria-hidden>
              <span>Learner</span>
              <span>Course</span>
              <span className="hidden @5xl:block">Source</span>
              {active && <><span>Follow-up</span><span className="text-right">Actions</span></>}
            </div>
            <ul className="divide-y divide-gray-200">
              {list.map((enquiry) => (
                <EnquiryRow key={enquiry.id} enquiry={enquiry} course={courses.data?.find((course) => course.id === enquiry.courseId)} onOpen={setDialog} />
              ))}
            </ul>
          </>
        )}
      </section>

      <EnquirySheet
        open={dialog?.kind === 'new'}
        courses={courses.data ?? []}
        onClose={closeDialog}
        onCreated={() => {
          setStatus('open')
          done()
        }}
      />
      {dialog?.kind === 'trial' && <TrialSheet enquiry={dialog.enquiry} onClose={closeDialog} onBooked={done} />}
      {dialog?.kind === 'followUp' && (
        <FollowUpDialog
          enquiry={dialog.enquiry}
          onClose={closeDialog}
          onSaved={() => {
            toast.success('Follow-up date saved')
            done()
          }}
        />
      )}
      {dialog?.kind === 'close' && (
        <CloseDialog
          enquiry={dialog.enquiry}
          onClose={closeDialog}
          onSaved={() => {
            toast.success(`Enquiry for ${dialog.enquiry.learner.fullName} closed`)
            done()
          }}
        />
      )}
    </>
  )
}

function FollowUpDialog({ enquiry, onClose, onSaved }: { enquiry: Enquiry; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(enquiry.followUpOn && enquiry.followUpOn >= puneDate() ? enquiry.followUpOn : puneDate())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await updateEnquiry(enquiry.id, { followUpOn: date })
      onSaved()
    } catch (cause) {
      setError(errorMessage(cause))
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      busy={saving}
      title="Change follow-up date"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving} disabled={!date}>
            Save date
          </Button>
        </>
      }
    >
      <p className="mb-4 text-[15px] text-gray-600">When should someone call {enquiry.learner.fullName} back?</p>
      {error && (
        <Alert tone="danger" className="mb-3">
          {error}
        </Alert>
      )}
      <TextField label="Follow up on" type="date" min={puneDate()} value={date} onChange={(event) => setDate(event.target.value)} />
    </Modal>
  )
}

function CloseDialog({ enquiry, onClose, onSaved }: { enquiry: Enquiry; onClose: () => void; onSaved: () => void }) {
  const [notes, setNotes] = useState(enquiry.notes)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await updateEnquiry(enquiry.id, { status: 'closed', notes: notes.trim() })
      onSaved()
    } catch (cause) {
      setError(errorMessage(cause))
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      title="Close this enquiry?"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Keep it open
          </Button>
          <Button variant="danger" onClick={save} loading={saving}>
            Close enquiry
          </Button>
        </>
      }
    >
      <p className="mb-4 text-[15px] text-gray-600">Use this when {enquiry.learner.fullName} is not joining. The record stays on file.</p>
      {error && (
        <Alert tone="danger" className="mb-3">
          {error}
        </Alert>
      )}
      <TextAreaField label="Why (optional)" value={notes} onChange={(event) => setNotes(event.target.value)} />
    </Modal>
  )
}
