import { Car, Moped, PersonSimpleWalk, Phone, WhatsappLogo } from '@phosphor-icons/react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { errorMessage } from '../../api/client'
import { createEnquiry } from '../../api/enquiries'
import { searchLearners } from '../../api/learners'
import { Alert, Button, CheckboxField, ChoiceField, SelectField, Sheet, TextAreaField, TextField, useToast, type Choice } from '../../components/ui'
import { addDays, formatPaise, formatPhone, puneDate } from '../../lib/format'
import { applyServerErrors } from '../../lib/forms'
import type { Course, Enquiry, EnquiryInput, EnquirySource, LearnerSummary, VehicleType } from '../../types'

interface FormValues {
  source: EnquirySource
  fullName: string
  phone: string
  email: string
  dateOfBirth: string
  address: string
  vehicleType: VehicleType
  courseId: string
  hasLearnerLicence: boolean
  wantsTrial: boolean
  pickupAddress: string
  pickupTimeNote: string
  byOther: boolean
  enquirerName: string
  enquirerPhone: string
  notes: string
  followUpOn: string
}

const SOURCES: Choice<EnquirySource>[] = [
  { value: 'call', label: 'Call', icon: Phone },
  { value: 'walk_in', label: 'Walk-in', icon: PersonSimpleWalk },
  { value: 'whatsapp', label: 'WhatsApp', icon: WhatsappLogo },
]

const VEHICLES: Choice<VehicleType>[] = [
  { value: 'car', label: 'Car', icon: Car },
  { value: 'scooter', label: 'Scooter', icon: Moped },
]

const PHONE = /^\+?[0-9][0-9 ]{8,14}$/
const optional = (value: string) => value.trim() || undefined
const formField = (path: string) => path.replace(/^learner\./, '')
const coursePrice = (course: Course) => (course.pricedPerLesson ? `${formatPaise(course.pricePaise)} per lesson` : formatPaise(course.pricePaise))

interface Props {
  open: boolean
  courses: Course[]
  onClose: () => void
  onCreated: (enquiry: Enquiry) => void
}

export function EnquirySheet({ open, courses, onClose, onCreated }: Props) {
  const toast = useToast()
  const today = puneDate()
  const [formError, setFormError] = useState<string | null>(null)
  // People already on file with this phone: null = not checked yet, [] = nobody.
  const [matches, setMatches] = useState<LearnerSummary[] | null>(null)
  const [choice, setChoice] = useState<number | 'new' | null>(null)

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    defaultValues: {
      source: 'call',
      fullName: '',
      phone: '',
      email: '',
      dateOfBirth: '',
      address: '',
      vehicleType: 'car',
      courseId: '',
      hasLearnerLicence: false,
      wantsTrial: false,
      pickupAddress: '',
      pickupTimeNote: '',
      byOther: false,
      enquirerName: '',
      enquirerPhone: '',
      notes: '',
      followUpOn: addDays(today, 1),
    },
  })

  const vehicleType = watch('vehicleType')
  const byOther = watch('byOther')
  const usingExisting = typeof choice === 'number'
  const chosen = matches?.find((person) => person.id === choice)
  const courseOptions = courses.filter((course) => course.vehicleType === null || course.vehicleType === vehicleType)

  function clearMatches() {
    setMatches(null)
    setChoice(null)
  }

  function close() {
    reset()
    clearMatches()
    setFormError(null)
    onClose()
  }

  async function submit(values: FormValues) {
    setFormError(null)
    const phone = values.phone.trim()
    let learnerId: number | undefined

    try {
      if (matches === null) {
        const found = (await searchLearners(phone)).filter((person) => person.phone.replace(/\D/g, '') === phone.replace(/\D/g, ''))
        setMatches(found)
        if (found.length > 0) return
      } else if (matches.length > 0) {
        if (choice === null) {
          setFormError('This phone number is already on file. Choose the person, or say this is someone new.')
          return
        }
        if (choice !== 'new') learnerId = choice
      }

      const input: EnquiryInput = {
        source: values.source,
        vehicleType: values.vehicleType,
        courseId: values.courseId ? Number(values.courseId) : undefined,
        hasLearnerLicence: values.hasLearnerLicence,
        wantsTrial: values.wantsTrial,
        pickupAddress: optional(values.pickupAddress),
        pickupTimeNote: optional(values.pickupTimeNote),
        enquirerName: values.byOther ? optional(values.enquirerName) : undefined,
        enquirerPhone: values.byOther ? optional(values.enquirerPhone) : undefined,
        notes: optional(values.notes),
        followUpOn: values.followUpOn,
        ...(learnerId
          ? { learnerId }
          : { learner: { fullName: values.fullName.trim(), phone, email: optional(values.email), dateOfBirth: optional(values.dateOfBirth), address: optional(values.address) } }),
      }
      const created = await createEnquiry(input)
      toast.success(`Enquiry saved for ${created.learner.fullName}`)
      reset()
      clearMatches()
      onCreated(created)
    } catch (error) {
      if (!applyServerErrors(error, setError, formField)) setFormError(errorMessage(error))
    }
  }

  return (
    <Sheet
      open={open}
      title="New enquiry"
      description="A call, a walk-in or a WhatsApp message. Set a follow-up date so nobody is forgotten."
      onClose={close}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="enquiry-form" loading={isSubmitting}>
            {matches && matches.length > 0 && choice === null ? 'Continue' : 'Save enquiry'}
          </Button>
        </>
      }
    >
      <form id="enquiry-form" onSubmit={handleSubmit(submit)} noValidate className="space-y-8">
        {formError && <Alert tone="danger">{formError}</Alert>}

        <section className="space-y-4">
          <h3 className="font-display text-lg font-semibold text-gray-950">The learner</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              hint="Checked against people already on file"
              error={errors.phone?.message}
              {...register('phone', {
                required: 'Enter the phone number',
                pattern: { value: PHONE, message: 'Enter a phone number with at least 10 digits' },
                onChange: clearMatches,
              })}
            />
            {!usingExisting && (
              <TextField label="Full name" autoComplete="off" error={errors.fullName?.message} {...register('fullName', { validate: (v) => usingExisting || v.trim().length > 0 || 'Enter the name' })} />
            )}
          </div>

          {matches && matches.length > 0 && (
            <div className="rounded-xl bg-amber-50 p-4 ring-1 ring-amber-200 ring-inset">
              <p className="font-semibold text-amber-950">This phone number is already on file</p>
              <p className="mt-0.5 text-[15px] text-amber-950/80">Families often share a phone. Is this one of these people?</p>
              <div className="mt-3 space-y-2" role="radiogroup" aria-label="Who is enquiring">
                {[...matches.map((person) => ({ key: person.id, title: person.fullName, detail: `${person.learnerCode}, ${formatPhone(person.phone)}` })), { key: 'new' as const, title: 'No, this is someone new', detail: '' }].map(
                  ({ key, title, detail }) => (
                    <label
                      key={key}
                      className="flex min-h-12 cursor-pointer items-center gap-3 rounded-lg bg-white px-3 py-2.5 ring-1 ring-amber-200 ring-inset transition-shadow duration-150 has-[:checked]:ring-2 has-[:checked]:ring-brand-600"
                    >
                      <input type="radio" name="same-phone" className="size-[18px] accent-brand-700" checked={choice === key} onChange={() => setChoice(key)} />
                      <span className="text-[15px]">
                        <span className="font-medium text-gray-950">{title}</span>
                        {detail && <span className="ml-2 text-gray-600 tabular-nums">{detail}</span>}
                      </span>
                    </label>
                  ),
                )}
              </div>
            </div>
          )}

          {chosen ? (
            <p className="text-[15px] text-gray-700">
              The enquiry will be added to <span className="font-medium text-gray-950">{chosen.fullName}</span>'s record.
            </p>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Email (optional)" type="email" autoComplete="off" error={errors.email?.message} {...register('email')} />
              <TextField label="Date of birth (optional)" type="date" max={today} error={errors.dateOfBirth?.message} {...register('dateOfBirth')} />
              <TextField label="Address (optional)" className="sm:col-span-2" autoComplete="off" error={errors.address?.message} {...register('address')} />
            </div>
          )}
        </section>

        <section className="space-y-4 border-t border-gray-200 pt-7">
          <h3 className="font-display text-lg font-semibold text-gray-950">What they want</h3>
          <ChoiceField label="How they reached us" choices={SOURCES} input={register('source', { required: true })} error={errors.source?.message} />
          <ChoiceField label="Vehicle" choices={VEHICLES} className="sm:max-w-[66%]" input={register('vehicleType', { required: true, onChange: () => setValue('courseId', '') })} error={errors.vehicleType?.message} />
          <SelectField label="Course they asked about (optional)" error={errors.courseId?.message} {...register('courseId')}>
            <option value="">Not decided yet</option>
            {courseOptions.map((course) => (
              <option key={course.id} value={course.id}>
                {course.name}, {coursePrice(course)}
              </option>
            ))}
          </SelectField>
          <div className="grid gap-2 sm:grid-cols-2">
            <CheckboxField label="Has a learner's licence" {...register('hasLearnerLicence')} />
            <CheckboxField label="Wants a trial lesson first" {...register('wantsTrial')} />
          </div>
          <TextField label="Pick-up address (optional)" autoComplete="off" error={errors.pickupAddress?.message} {...register('pickupAddress')} />
          <TextField label="When to pick them up (optional)" hint="For example: weekdays before 8 AM" autoComplete="off" error={errors.pickupTimeNote?.message} {...register('pickupTimeNote')} />
        </section>

        <section className="space-y-4 border-t border-gray-200 pt-7">
          <h3 className="font-display text-lg font-semibold text-gray-950">Follow-up</h3>
          <CheckboxField label="Someone else is asking for them" hint="For example a parent" {...register('byOther')} />
          {byOther && (
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Their name" autoComplete="off" error={errors.enquirerName?.message} {...register('enquirerName', { validate: (v) => !byOther || v.trim().length > 0 || 'Enter their name' })} />
              <TextField label="Their phone (optional)" type="tel" inputMode="tel" autoComplete="off" error={errors.enquirerPhone?.message} {...register('enquirerPhone')} />
            </div>
          )}
          <TextField label="Follow up on" type="date" min={today} className="sm:max-w-[16rem]" error={errors.followUpOn?.message} {...register('followUpOn', { required: 'Choose a follow-up date' })} />
          <TextAreaField label="Notes (optional)" error={errors.notes?.message} {...register('notes')} />
        </section>
      </form>
    </Sheet>
  )
}
