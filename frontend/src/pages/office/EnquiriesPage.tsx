import { CalendarDots, CaretDown, ChatsCircle, IdentificationBadge, PersonSimpleWalk, Phone, Plus, SteeringWheel, WhatsappLogo, XCircle, type Icon } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { isOverdue, listEnquiries, updateEnquiry } from '../../api/enquiries'
import { getCourses } from '../../api/lookups'
import { Alert, Badge, Button, buttonClass, Empty, Menu, Modal, PageHeader, Skeleton, TextAreaField, TextField, useToast, type MenuItem } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { daysFromToday, formatPhone, formatPlainDate, initials, puneDate } from '../../lib/format'
import type { Enquiry, EnquirySource, EnquiryStatus } from '../../types'
import { EnquirySheet } from './EnquirySheet'
import { TrialSheet } from './TrialSheet'

const TABS: { value: EnquiryStatus; label: string; noun: string }[] = [
  { value: 'open', label: 'Open', noun: 'open' },
  { value: 'trial_booked', label: 'Trial booked', noun: 'with a trial booked' },
  { value: 'enrolled', label: 'Enrolled', noun: 'enrolled' },
  { value: 'closed', label: 'Closed', noun: 'closed' },
]

const SOURCE: Record<EnquirySource, { label: string; icon: Icon }> = {
  call: { label: 'Phone call', icon: Phone },
  walk_in: { label: 'Walk-in', icon: PersonSimpleWalk },
  whatsapp: { label: 'WhatsApp', icon: WhatsappLogo },
}

// Learner | Wants | Follow-up | Actions, with "Came by" as its own column from 1280px
const COLUMNS = 'md:grid-cols-[minmax(0,1.3fr)_minmax(0,1.5fr)_9.5rem_11rem] xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1.6fr)_8.5rem_9.5rem_11rem]'

type Dialog = { kind: 'new' } | { kind: 'trial' | 'followUp' | 'close'; enquiry: Enquiry } | null

function FollowUp({ enquiry }: { enquiry: Enquiry }) {
  if (enquiry.status === 'enrolled' || enquiry.status === 'closed') return <p className="text-sm text-gray-500">Not needed</p>
  if (!enquiry.followUpOn)
    return (
      <div>
        <Badge tone="warning">No date set</Badge>
      </div>
    )
  const days = daysFromToday(enquiry.followUpOn)
  const chip =
    days < 0 ? <Badge tone="danger">Overdue by {-days} {days === -1 ? 'day' : 'days'}</Badge> : days === 0 ? <Badge tone="warning">Today</Badge> : days === 1 ? <Badge>Tomorrow</Badge> : days < 7 ? <Badge>In {days} days</Badge> : null
  return (
    <div className="flex flex-col items-start gap-1">
      {chip}
      <span className={`tabular-nums ${chip ? 'text-[13px] text-gray-600' : 'text-[15px] text-gray-800'}`}>{formatPlainDate(enquiry.followUpOn)}</span>
    </div>
  )
}

function RowsSkeleton() {
  return (
    <ul aria-hidden>
      {Array.from({ length: 4 }, (_, i) => (
        <li key={i} className={`grid items-center gap-x-6 gap-y-3 border-b border-gray-100 px-5 py-5 last:border-0 ${COLUMNS}`}>
          <div className="flex items-center gap-3">
            <Skeleton className="size-10 rounded-lg" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3.5 w-24" />
            </div>
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3.5 w-28" />
          </div>
          <Skeleton className="hidden h-4 w-20 xl:block" />
          <Skeleton className="hidden h-5 w-24 md:block" />
          <Skeleton className="hidden h-9 w-full md:block" />
        </li>
      ))}
    </ul>
  )
}

export default function EnquiriesPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const [status, setStatus] = useState<EnquiryStatus>('open')
  const [dialog, setDialog] = useState<Dialog>(null)
  const enquiries = useLoad(() => listEnquiries(status), [status])
  const courses = useLoad(getCourses, [])
  const courseName = (id: number | null) => courses.data?.find((course) => course.id === id)?.name ?? null

  const tab = TABS.find((t) => t.value === status)!
  const list = enquiries.data ?? []
  const overdue = list.filter(isOverdue).length

  const closeDialog = () => setDialog(null)
  const done = () => {
    setDialog(null)
    enquiries.reload()
  }

  function actionsFor(enquiry: Enquiry): { primary: 'trial' | 'enrol'; more: MenuItem[] } {
    const enrol: MenuItem = { label: 'Enrol', icon: IdentificationBadge, onSelect: () => navigate(`/office/enrol/${enquiry.id}`) }
    const trial: MenuItem = { label: 'Book trial', icon: SteeringWheel, onSelect: () => setDialog({ kind: 'trial', enquiry }) }
    const rest: MenuItem[] = [
      { label: 'Change follow-up date', icon: CalendarDots, onSelect: () => setDialog({ kind: 'followUp', enquiry }) },
      { label: 'Close enquiry', icon: XCircle, tone: 'danger', onSelect: () => setDialog({ kind: 'close', enquiry }) },
    ]
    if (enquiry.status === 'open' && enquiry.wantsTrial) return { primary: 'trial', more: [enrol, ...rest] }
    if (enquiry.status === 'open') return { primary: 'enrol', more: [trial, ...rest] }
    return { primary: 'enrol', more: rest }
  }

  return (
    <>
      <PageHeader
        title="Enquiries"
        description="Every call, walk-in and WhatsApp message. Overdue follow-ups come first."
        actions={
          <Button onClick={() => setDialog({ kind: 'new' })}>
            <Plus className="size-[18px]" weight="bold" aria-hidden />
            New enquiry
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="no-scrollbar -mx-1 flex max-w-full overflow-x-auto px-1">
          <div className="inline-flex rounded-lg bg-gray-200/70 p-1" role="group" aria-label="Show enquiries that are">
            {TABS.map((t) => (
              <button
                key={t.value}
                type="button"
                aria-pressed={status === t.value}
                onClick={() => setStatus(t.value)}
                className={`h-8 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-150 ${
                  status === t.value ? 'bg-white text-gray-950 shadow-xs ring-1 ring-gray-200' : 'text-gray-600 hover:text-gray-950'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        {enquiries.data && (
          <p className="text-sm text-gray-600 tabular-nums" aria-live="polite">
            {list.length} {list.length === 1 ? 'enquiry' : 'enquiries'} {tab.noun}
            {overdue > 0 && <span className="font-medium text-red-700">, {overdue} overdue</span>}
          </p>
        )}
      </div>

      {enquiries.error ? (
        <Alert tone="danger" title="Could not load the enquiries">
          <p>{enquiries.error}</p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={enquiries.reload}>
            Try again
          </Button>
        </Alert>
      ) : enquiries.loading && !enquiries.data ? (
        <div className="rounded-xl bg-white shadow-surface ring-1 ring-gray-200/80">
          <RowsSkeleton />
        </div>
      ) : list.length === 0 ? (
        <Empty
          icon={ChatsCircle}
          title={status === 'open' ? 'No open enquiries' : `No enquiries ${tab.noun}`}
          action={
            status === 'open' && (
              <Button onClick={() => setDialog({ kind: 'new' })}>
                <Plus className="size-[18px]" weight="bold" aria-hidden />
                New enquiry
              </Button>
            )
          }
        >
          {status === 'open' ? 'When someone calls, walks in or sends a WhatsApp message, add them here with a follow-up date.' : 'They will show up here as enquiries move along.'}
        </Empty>
      ) : (
        <div className={`rounded-xl bg-white shadow-surface ring-1 ring-gray-200/80 transition-opacity duration-150 ${enquiries.loading ? 'opacity-60' : ''}`}>
          <div className={`hidden items-center gap-x-6 rounded-t-xl border-b border-gray-200 bg-gray-50/80 px-5 py-2.5 text-[13px] font-medium text-gray-600 md:grid ${COLUMNS}`} aria-hidden>
            <span>Learner</span>
            <span>Wants</span>
            <span className="hidden xl:block">Came by</span>
            <span>Follow-up</span>
            <span className="text-right">Actions</span>
          </div>
          <ul>
            {list.map((enquiry) => {
              const { icon: SourceIcon, label: sourceLabel } = SOURCE[enquiry.source]
              const course = courseName(enquiry.courseId)
              const actionable = enquiry.status === 'open' || enquiry.status === 'trial_booked'
              const actions = actionable ? actionsFor(enquiry) : null
              return (
                <li
                  key={enquiry.id}
                  className={`grid gap-x-6 gap-y-3 border-b border-gray-100 px-4 py-4 transition-colors duration-150 last:rounded-b-xl last:border-0 hover:bg-gray-50/70 sm:px-5 md:items-center ${COLUMNS}`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-gray-100 font-display text-[15px] font-semibold text-gray-700 ring-1 ring-gray-200" aria-hidden>
                      {initials(enquiry.learner.fullName)}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-medium text-gray-950" title={enquiry.learner.fullName}>
                        {enquiry.learner.fullName}
                      </p>
                      <p className="flex flex-wrap gap-x-2.5 text-sm text-gray-600 tabular-nums">
                        <a href={`tel:${enquiry.learner.phone}`} className="underline decoration-gray-300 underline-offset-2 hover:text-gray-950 hover:decoration-gray-500">
                          {formatPhone(enquiry.learner.phone)}
                        </a>
                        <span>{enquiry.learner.learnerCode}</span>
                      </p>
                      {enquiry.enquirerName && <p className="mt-0.5 text-sm text-gray-600">Asked by {enquiry.enquirerName}</p>}
                    </div>
                  </div>

                  <div className="min-w-0 pl-[3.25rem] md:pl-0">
                    <p className="text-[15px] text-gray-900">
                      {enquiry.vehicleType === 'car' ? 'Car' : 'Scooter'}
                      {course && <span className="text-gray-600">, {course}</span>}
                    </p>
                    {(enquiry.wantsTrial || enquiry.hasLearnerLicence || enquiry.pickupAddress) && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {enquiry.wantsTrial && <Badge tone="info">Trial first</Badge>}
                        {enquiry.hasLearnerLicence && <Badge>Has learner's licence</Badge>}
                        {enquiry.pickupAddress && <Badge>Pick-up</Badge>}
                      </div>
                    )}
                    {enquiry.notes && <p className="mt-1.5 line-clamp-2 text-sm text-gray-600">{enquiry.notes}</p>}
                    <p className="mt-1.5 hidden items-center gap-1.5 text-sm text-gray-600 md:flex xl:hidden">
                      <SourceIcon className="size-4 shrink-0 text-gray-500" aria-hidden />
                      {sourceLabel}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-start gap-x-5 gap-y-2 pl-[3.25rem] md:contents">
                    <p className="flex items-center gap-1.5 text-[15px] text-gray-700 md:hidden xl:flex">
                      <SourceIcon className="size-[18px] shrink-0 text-gray-500" aria-hidden />
                      {sourceLabel}
                    </p>
                    <FollowUp enquiry={enquiry} />
                  </div>

                  <div className="flex items-center gap-2 pl-[3.25rem] md:justify-end md:pl-0">
                    {actions &&
                      (actions.primary === 'trial' ? (
                        <Button variant="secondary" size="sm" onClick={() => setDialog({ kind: 'trial', enquiry })}>
                          Book trial
                        </Button>
                      ) : (
                        <Link to={`/office/enrol/${enquiry.id}`} className={buttonClass('secondary', 'sm')}>
                          Enrol
                        </Link>
                      ))}
                    {actions && (
                      <Menu
                        label={`More actions for ${enquiry.learner.fullName}`}
                        triggerClassName={buttonClass('ghost', 'sm')}
                        trigger={
                          <>
                            More
                            <CaretDown className="size-4" aria-hidden />
                          </>
                        }
                        items={actions.more}
                      />
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}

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
