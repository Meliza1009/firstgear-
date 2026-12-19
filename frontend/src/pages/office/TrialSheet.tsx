import { CalendarDots, CheckCircle, SlidersHorizontal } from '@phosphor-icons/react'
import { useState } from 'react'
import { apiError, errorMessage } from '../../api/client'
import { bookTrial, getTrialAvailability } from '../../api/scheduling'
import { SlotPicker } from '../../components/SlotPicker'
import { Alert, Button, CheckboxField, Sheet, TextField, useToast } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { addDays, formatDayTime, puneDate } from '../../lib/format'
import type { Enquiry } from '../../types'

interface Props {
  enquiry: Enquiry
  onClose: () => void
  onBooked: () => void
}

export function TrialSheet({ enquiry, onClose, onBooked }: Props) {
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
      toast.success(`Trial booked for ${formatDayTime(lesson.startsAt)} with ${lesson.instructorName} in ${lesson.vehicleLabel}`)
      onBooked()
    } catch (error) {
      const body = apiError(error)
      if (body?.code === 'SLOT_UNAVAILABLE') {
        setAlternatives((body.details as { alternatives?: string[] } | undefined)?.alternatives ?? [])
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
    <Sheet
      open
      title="Book a trial lesson"
      description={`${enquiry.learner.fullName} · ${enquiry.vehicleType === 'car' ? 'Car · 45 min' : 'Scooter · 30 min'} · Free trial`}
      onClose={onClose}
      footer={
        <>
          <p aria-live="polite" className="mr-auto flex w-full items-center gap-2 text-[15px] text-gray-600 sm:w-auto">
            {selected ? (
              <>
                <CheckCircle className="size-5 text-brand-600" weight="fill" aria-hidden />
                <span className="font-semibold text-gray-950">{formatDayTime(selected)}</span>
              </>
            ) : 'Choose a time'}
          </p>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={confirm} disabled={!selected} loading={saving}>
            Book trial
          </Button>
        </>
      }
    >
      <div className="space-y-7">
        {formError && <Alert tone="danger">{formError}</Alert>}
        <section>
          <h3 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold text-gray-950">
            <SlidersHorizontal className="size-[22px] text-brand-600" weight="duotone" aria-hidden />
            Preferences
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            <CheckboxField
              label="Woman instructor"
              checked={womanInstructor}
              onChange={(event) => {
                setWomanInstructor(event.target.checked)
                setSelected(null)
                setAlternatives([])
              }}
            />
            <CheckboxField label="Pick up from home" checked={pickup} onChange={(event) => setPickup(event.target.checked)} />
          </div>
          {pickup && <TextField label="Pick-up address" className="mt-3" value={pickupAddress} onChange={(event) => setPickupAddress(event.target.value)} autoComplete="off" />}
        </section>
        <section className="border-t border-gray-200 pt-6">
          <h3 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold text-gray-950">
            <CalendarDots className="size-[22px] text-brand-600" weight="duotone" aria-hidden />
            Day and time
          </h3>
          <SlotPicker
            date={date}
            onDateChange={changeDate}
            slots={availability.data?.slots ?? null}
            loading={availability.loading}
            error={availability.error}
            selected={selected}
            onSelect={(iso) => {
              setSelected(iso)
              setAlternatives([])
            }}
            alternatives={alternatives}
          />
        </section>
      </div>
    </Sheet>
  )
}
