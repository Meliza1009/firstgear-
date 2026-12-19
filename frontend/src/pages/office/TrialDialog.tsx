import { useState } from 'react'
import { apiError, errorMessage } from '../../api/client'
import { bookTrial, getTrialAvailability } from '../../api/scheduling'
import { SlotPicker } from '../../components/SlotPicker'
import { Alert, Button, CheckboxField, Modal, TextField, useToast } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { addDays, formatDayTime, puneDate } from '../../lib/format'
import type { Enquiry } from '../../types'

interface Props {
  enquiry: Enquiry
  onClose: () => void
  onBooked: () => void
}

export function TrialDialog({ enquiry, onClose, onBooked }: Props) {
  const toast = useToast()
  const [date, setDate] = useState(addDays(puneDate(), 1))
  const [womanInstructor, setWomanInstructor] = useState(false)
  const [pickup, setPickup] = useState(enquiry.pickupAddress !== '')
  const [pickupAddress, setPickupAddress] = useState(enquiry.pickupAddress)
  const [selected, setSelected] = useState<string | null>(null)
  const [alternatives, setAlternatives] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const availability = useLoad(() => getTrialAvailability({ vehicleType: enquiry.vehicleType, womanInstructor, date }), [enquiry.vehicleType, womanInstructor, date])

  function changeDate(next: string) {
    setDate(next)
    setSelected(null)
    setAlternatives([])
  }

  async function confirm() {
    if (!selected) return
    if (pickup && !pickupAddress.trim()) {
      setFormError('Enter the pick-up address, or untick pick-up.')
      return
    }
    setSaving(true)
    setFormError(null)
    try {
      const lesson = await bookTrial(enquiry.id, { startsAt: selected, womanInstructor, pickup, pickupAddress: pickup ? pickupAddress.trim() : undefined })
      toast.success(`Trial booked: ${formatDayTime(lesson.startsAt)} with ${lesson.instructorName}, ${lesson.vehicleLabel}`)
      onBooked()
    } catch (error) {
      const body = apiError(error)
      if (body?.code === 'SLOT_UNAVAILABLE') {
        const offered = (body.details as { alternatives?: string[] } | undefined)?.alternatives ?? []
        setAlternatives(offered)
        setSelected(null)
        availability.reload()
      } else {
        setFormError(errorMessage(error))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      wide
      title={`Trial lesson for ${enquiry.learner.fullName}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={confirm} disabled={!selected} loading={saving}>
            {selected ? `Book ${formatDayTime(selected)}` : 'Choose a time'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {formError && <Alert tone="danger">{formError}</Alert>}
        <p className="text-sm text-slate-600">
          {enquiry.vehicleType === 'car' ? 'Car, 45 minutes.' : 'Scooter, 30 minutes.'} A trial lesson is not billed.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <CheckboxField label="Woman instructor" checked={womanInstructor} onChange={(e) => { setWomanInstructor(e.target.checked); setSelected(null) }} />
          <CheckboxField label="Pick up from home" checked={pickup} onChange={(e) => setPickup(e.target.checked)} />
          {pickup && <TextField label="Pick-up address" className="sm:col-span-2" value={pickupAddress} onChange={(e) => setPickupAddress(e.target.value)} autoComplete="off" />}
        </div>
        <SlotPicker
          date={date}
          onDateChange={changeDate}
          slots={availability.data?.slots ?? null}
          loading={availability.loading}
          error={availability.error}
          selected={selected}
          onSelect={(iso) => { setSelected(iso); setAlternatives([]) }}
          alternatives={alternatives}
        />
      </div>
    </Modal>
  )
}
