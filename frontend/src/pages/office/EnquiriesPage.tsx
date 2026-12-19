import { ChatsCircle, Plus } from '@phosphor-icons/react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { errorMessage } from '../../api/client'
import { isOverdue, listEnquiries, updateEnquiry } from '../../api/enquiries'
import { getCourses } from '../../api/lookups'
import { Alert, Badge, Button, buttonClass, Empty, Modal, PageHeader, PageSpinner, Table, Td, TextAreaField, TextField, Th, useToast } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { formatPlainDate, puneDate } from '../../lib/format'
import type { Enquiry, EnquirySource, EnquiryStatus } from '../../types'
import { EnquiryFormModal } from './EnquiryFormModal'
import { TrialDialog } from './TrialDialog'

const TABS: { value: EnquiryStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'trial_booked', label: 'Trial booked' },
  { value: 'enrolled', label: 'Enrolled' },
  { value: 'closed', label: 'Closed' },
]

const SOURCE: Record<EnquirySource, string> = { call: 'Phone call', walk_in: 'Walk-in', whatsapp: 'WhatsApp' }

type Dialog = { kind: 'new' } | { kind: 'trial' | 'followUp' | 'close'; enquiry: Enquiry } | null

function FollowUp({ enquiry }: { enquiry: Enquiry }) {
  if (enquiry.status === 'enrolled' || enquiry.status === 'closed') return <span className="text-slate-400">—</span>
  if (!enquiry.followUpOn) return <Badge tone="warning">No date set</Badge>
  if (isOverdue(enquiry)) return <Badge tone="danger">Overdue · {formatPlainDate(enquiry.followUpOn)}</Badge>
  if (enquiry.followUpOn === puneDate()) return <Badge tone="warning">Today</Badge>
  return <span>{formatPlainDate(enquiry.followUpOn)}</span>
}

export default function EnquiriesPage() {
  const toast = useToast()
  const [status, setStatus] = useState<EnquiryStatus>('open')
  const [dialog, setDialog] = useState<Dialog>(null)
  const enquiries = useLoad(() => listEnquiries(status), [status])
  const courses = useLoad(getCourses, [])
  const courseName = (id: number | null) => courses.data?.find((c) => c.id === id)?.name ?? null

  const closeDialog = () => setDialog(null)
  const done = () => {
    setDialog(null)
    enquiries.reload()
  }

  return (
    <>
      <PageHeader
        title="Enquiries"
        description="Every call, walk-in and WhatsApp message. Overdue follow-ups come first."
        actions={
          <Button onClick={() => setDialog({ kind: 'new' })}>
            <Plus className="size-5" aria-hidden />
            New enquiry
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Show enquiries that are">
        {TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            aria-pressed={status === tab.value}
            onClick={() => setStatus(tab.value)}
            className={`h-9 rounded-full px-4 text-sm font-medium transition-colors ${status === tab.value ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100'}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {enquiries.error ? (
        <Alert tone="danger" title="Could not load the enquiries">
          {enquiries.error}{' '}
          <button type="button" className="font-semibold underline" onClick={enquiries.reload}>
            Try again
          </button>
        </Alert>
      ) : enquiries.loading && !enquiries.data ? (
        <PageSpinner />
      ) : !enquiries.data || enquiries.data.length === 0 ? (
        <Empty icon={ChatsCircle} title={status === 'open' ? 'No open enquiries' : 'Nothing here'}>
          {status === 'open' ? 'When someone calls, walks in or messages, add them here so they are not forgotten.' : undefined}
        </Empty>
      ) : (
        <Table caption="Enquiries">
          <thead>
            <tr>
              <Th>Learner</Th>
              <Th>Wants</Th>
              <Th>Came by</Th>
              <Th>Follow up</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {enquiries.data.map((enquiry) => (
              <tr key={enquiry.id}>
                <Td>
                  <p className="font-medium text-slate-900">{enquiry.learner.fullName}</p>
                  <p className="text-slate-600">
                    <a href={`tel:${enquiry.learner.phone}`} className="underline decoration-slate-300 hover:decoration-slate-600">
                      {enquiry.learner.phone}
                    </a>{' '}
                    · {enquiry.learner.learnerCode}
                  </p>
                  {enquiry.enquirerName && <p className="text-slate-500">Asked by {enquiry.enquirerName}</p>}
                </Td>
                <Td>
                  <p>
                    {enquiry.vehicleType === 'car' ? 'Car' : 'Scooter'}
                    {courseName(enquiry.courseId) ? ` · ${courseName(enquiry.courseId)}` : ''}
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {enquiry.wantsTrial && <Badge tone="info">Trial first</Badge>}
                    {enquiry.hasLearnerLicence && <Badge>Has learner's licence</Badge>}
                    {enquiry.pickupAddress && <Badge>Pick-up</Badge>}
                  </div>
                  {enquiry.notes && <p className="mt-1 max-w-xs text-slate-500">{enquiry.notes}</p>}
                </Td>
                <Td>{SOURCE[enquiry.source]}</Td>
                <Td>
                  <FollowUp enquiry={enquiry} />
                </Td>
                <Td>
                  {(enquiry.status === 'open' || enquiry.status === 'trial_booked') && (
                    <div className="flex flex-wrap justify-end gap-2">
                      {enquiry.status === 'open' && (
                        <Button variant="secondary" size="sm" onClick={() => setDialog({ kind: 'trial', enquiry })}>
                          Book trial
                        </Button>
                      )}
                      <Link to={`/office/enrol/${enquiry.id}`} className={buttonClass('primary', 'sm')}>
                        Enrol
                      </Link>
                      <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: 'followUp', enquiry })}>
                        Follow-up date
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setDialog({ kind: 'close', enquiry })}>
                        Close
                      </Button>
                    </div>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <EnquiryFormModal
        open={dialog?.kind === 'new'}
        courses={courses.data ?? []}
        onClose={closeDialog}
        onCreated={() => {
          setStatus('open')
          done()
        }}
      />
      {dialog?.kind === 'trial' && <TrialDialog enquiry={dialog.enquiry} onClose={closeDialog} onBooked={done} />}
      {dialog?.kind === 'followUp' && <FollowUpDialog enquiry={dialog.enquiry} onClose={closeDialog} onSaved={() => { toast.success('Follow-up date saved'); done() }} />}
      {dialog?.kind === 'close' && <CloseDialog enquiry={dialog.enquiry} onClose={closeDialog} onSaved={() => { toast.success('Enquiry closed'); done() }} />}
    </>
  )
}

function FollowUpDialog({ enquiry, onClose, onSaved }: { enquiry: Enquiry; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(enquiry.followUpOn ?? puneDate())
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
      title={`Follow up with ${enquiry.learner.fullName}`}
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
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <TextField label="Follow up on" type="date" min={puneDate()} value={date} onChange={(e) => setDate(e.target.value)} />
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
      title={`Close the enquiry for ${enquiry.learner.fullName}?`}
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
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      <p className="mb-3 text-sm text-slate-600">Use this when the person is not joining. The record stays on file.</p>
      <TextAreaField label="Why (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
    </Modal>
  )
}
