import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { errorMessage } from '../../api/client'
import { createEnquiry } from '../../api/enquiries'
import { searchLearners } from '../../api/learners'
import { Alert, Button, CheckboxField, Modal, SelectField, TextAreaField, TextField, useToast } from '../../components/ui'
import { addDays, puneDate } from '../../lib/format'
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

const PHONE = /^\+?[0-9][0-9 ]{8,14}$/
const optional = (value: string) => value.trim() || undefined
const formField = (path: string) => path.replace(/^learner\./, '')

interface Props {
  open: boolean
  courses: Course[]
  onClose: () => void
  onCreated: (enquiry: Enquiry) => void
}

export function EnquiryFormModal({ open, courses, onClose, onCreated }: Props) {
  const toast = useToast()
  const today = puneDate()
  const [formError, setFormError] = useState<string | null>(null)
  // Same phone already on file: null = not checked yet, [] = nobody, otherwise the people found.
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
  const courseOptions = courses.filter((c) => c.vehicleType === null || c.vehicleType === vehicleType)

  function close() {
    reset()
    setMatches(null)
    setChoice(null)
    setFormError(null)
    onClose()
  }

  async function submit(values: FormValues) {
    setFormError(null)
    const phone = values.phone.trim()
    let learnerId: number | undefined

    try {
      if (matches === null) {
        const found = (await searchLearners(phone)).filter((l) => l.phone === phone)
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
      setMatches(null)
      setChoice(null)
      onCreated(created)
    } catch (error) {
      if (!applyServerErrors(error, setError, formField)) setFormError(errorMessage(error))
    }
  }

  return (
    <Modal
      open={open}
      title="New enquiry"
      onClose={close}
      wide
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="enquiry-form" loading={isSubmitting}>
            Save enquiry
          </Button>
        </>
      }
    >
      <form id="enquiry-form" onSubmit={handleSubmit(submit)} noValidate className="space-y-5">
        {formError && <Alert tone="danger">{formError}</Alert>}

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-semibold text-slate-900">Who is the learner?</legend>
          <TextField
            label="Phone"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            error={errors.phone?.message}
            {...register('phone', {
              required: 'Enter the phone number',
              pattern: { value: PHONE, message: 'Enter a phone number with at least 10 digits' },
              onChange: () => {
                setMatches(null)
                setChoice(null)
              },
            })}
          />
          <TextField
            label="Full name"
            autoComplete="off"
            disabled={usingExisting}
            error={errors.fullName?.message}
            {...register('fullName', { validate: (v) => usingExisting || v.trim().length > 0 || 'Enter the name' })}
          />

          {matches && matches.length > 0 && (
            <div className="sm:col-span-2">
              <Alert tone="warning" title="This phone number is already on file">
                <p className="mb-2">Families often share a phone. Is this one of these people?</p>
                <div className="space-y-2">
                  {matches.map((person) => (
                    <label key={person.id} className="flex min-h-11 items-center gap-3 rounded-lg border border-amber-300 bg-white px-3 py-2 text-slate-900">
                      <input type="radio" name="same-phone" className="size-5 accent-brand-600" checked={choice === person.id} onChange={() => setChoice(person.id)} />
                      <span>
                        <span className="font-medium">{person.fullName}</span> <span className="text-slate-500">· {person.learnerCode}</span>
                      </span>
                    </label>
                  ))}
                  <label className="flex min-h-11 items-center gap-3 rounded-lg border border-amber-300 bg-white px-3 py-2 text-slate-900">
                    <input type="radio" name="same-phone" className="size-5 accent-brand-600" checked={choice === 'new'} onChange={() => setChoice('new')} />
                    <span className="font-medium">No, this is someone new</span>
                  </label>
                </div>
              </Alert>
            </div>
          )}

          {!usingExisting && (
            <>
              <TextField label="Email (optional)" type="email" autoComplete="off" error={errors.email?.message} {...register('email')} />
              <TextField label="Date of birth (optional)" type="date" max={today} error={errors.dateOfBirth?.message} {...register('dateOfBirth')} />
              <TextField label="Address (optional)" className="sm:col-span-2" autoComplete="off" error={errors.address?.message} {...register('address')} />
            </>
          )}
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-semibold text-slate-900">What do they want?</legend>
          <SelectField label="How did they reach us?" error={errors.source?.message} {...register('source', { required: true })}>
            <option value="call">Phone call</option>
            <option value="walk_in">Walk-in</option>
            <option value="whatsapp">WhatsApp</option>
          </SelectField>
          <SelectField label="Vehicle" error={errors.vehicleType?.message} {...register('vehicleType', { required: true, onChange: () => setValue('courseId', '') })}>
            <option value="car">Car</option>
            <option value="scooter">Scooter</option>
          </SelectField>
          <SelectField label="Course they asked about (optional)" className="sm:col-span-2" error={errors.courseId?.message} {...register('courseId')}>
            <option value="">Not decided yet</option>
            {courseOptions.map((course) => (
              <option key={course.id} value={course.id}>
                {course.name}
              </option>
            ))}
          </SelectField>
          <CheckboxField label="Already has a learner's licence" {...register('hasLearnerLicence')} />
          <CheckboxField label="Wants a trial lesson first" {...register('wantsTrial')} />
          <TextField label="Pick-up address (optional)" className="sm:col-span-2" autoComplete="off" error={errors.pickupAddress?.message} {...register('pickupAddress')} />
          <TextField label="When to pick them up (optional)" className="sm:col-span-2" hint="For example: weekdays before 8 AM" autoComplete="off" error={errors.pickupTimeNote?.message} {...register('pickupTimeNote')} />
        </fieldset>

        <fieldset className="grid gap-4 sm:grid-cols-2">
          <legend className="mb-3 text-sm font-semibold text-slate-900">Follow-up</legend>
          <CheckboxField className="sm:col-span-2" label="Someone else is enquiring for the learner" hint="For example a parent" {...register('byOther')} />
          {byOther && (
            <>
              <TextField label="Their name" autoComplete="off" error={errors.enquirerName?.message} {...register('enquirerName', { validate: (v) => v.trim().length > 0 || 'Enter their name' })} />
              <TextField label="Their phone" type="tel" inputMode="tel" autoComplete="off" error={errors.enquirerPhone?.message} {...register('enquirerPhone')} />
            </>
          )}
          <TextField
            label="Follow up on"
            type="date"
            min={today}
            error={errors.followUpOn?.message}
            {...register('followUpOn', { required: 'Choose a follow-up date so this enquiry is not forgotten' })}
          />
          <TextAreaField label="Notes (optional)" className="sm:col-span-2" error={errors.notes?.message} {...register('notes')} />
        </fieldset>
      </form>
    </Modal>
  )
}
