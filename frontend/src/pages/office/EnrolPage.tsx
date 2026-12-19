import { ArrowLeft, Car, CheckCircle, Moped, Plus, Receipt, SteeringWheel, Trash, UserCircle, type Icon } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { useFieldArray, useForm } from 'react-hook-form'
import { Link, useParams } from 'react-router-dom'
import { errorCode, errorMessage } from '../../api/client'
import { enrol, getEnquiryForEnrolment, type EnrolmentRequest, type EnrolmentResult } from '../../api/enrolment'
import { getCourses } from '../../api/lookups'
import { Alert, Button, buttonClass, Card, CheckboxField, ChoiceField, PageHeader, PageSpinner, SelectField, Sheet, TextField } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { formatPaise, formatPhone, initials, puneDate } from '../../lib/format'
import { applyServerErrors } from '../../lib/forms'
import type { Course, Enquiry, LearnerSummary, VehicleType } from '../../types'

interface Values {
  learnerEmail: string
  dateOfBirth: string
  confirmAge: boolean
  courseId: string
  vehicleType: VehicleType
  lessonsPurchased: string
  wantsPickup: boolean
  pickupAddress: string
  wantsWomanInstructor: boolean
  addParent: boolean
  parent: { fullName: string; email: string; phone: string; paysForCourse: boolean }
  governmentFees: { description: string; amount: string }[]
}

const emailPattern = { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email address' }
const vehicles = [
  { value: 'car', label: 'Car', icon: Car },
  { value: 'scooter', label: 'Scooter', icon: Moped },
] as const

function ageOn(birth: string, today: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(birth) || birth > today) return null
  return Number(today.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(today.slice(5) < birth.slice(5))
}

function toPaise(amount: string) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim())
  if (!match) return null
  const value = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return value > 0 && value <= 2147483647 ? value : null
}

function Heading({ icon: Symbol, title }: { icon: Icon; title: string }) {
  return (
    <h2 className="flex items-center gap-2 text-lg font-semibold text-gray-950">
      <Symbol className="size-[22px] text-brand-600" weight="duotone" aria-hidden />
      {title}
    </h2>
  )
}

function Confirmation({ result, name, parent, onClose }: { result: EnrolmentResult; name: string; parent: boolean; onClose?: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  const accounts = [
    { role: 'Learner', login: result.learnerLogin },
    ...(parent ? [{ role: 'Parent', login: result.parentLogin }] : []),
  ]
  return (
    <Card className="max-w-2xl space-y-5 wrap-anywhere">
      <h2 ref={heading} tabIndex={-1} className="flex scroll-mt-24 items-center gap-2 text-xl font-semibold text-gray-950 focus:outline-none">
        <CheckCircle className="size-7 shrink-0 text-emerald-600" weight="fill" aria-hidden />
        Enrolment complete
      </h2>
      <p>{name} is enrolled. Bill {result.invoice.invoiceNo} totals <strong>{formatPaise(result.invoice.totalPaise)}</strong>.</p>
      {accounts.some((account) => account.login) && (
        <Alert tone="warning" title="Temporary passwords appear only once">
          Give each person their own sign-in details before leaving this page.
        </Alert>
      )}
      {accounts.map(({ role, login }) => (
        <section key={role} className="rounded-xl bg-gray-50 p-4">
          <h3 className="font-semibold">{role} account</h3>
          {login ? (
            <dl className="mt-2 grid gap-x-4 gap-y-1 text-[15px] sm:grid-cols-[auto_1fr]">
              <dt className="text-gray-600">Email</dt><dd>{login.email}</dd>
              <dt className="text-gray-600">Temporary password</dt>
              <dd className="font-mono break-all select-all">{login.temporaryPassword}</dd>
            </dl>
          ) : <p className="mt-1 text-sm text-gray-600">Use the existing sign-in details.</p>}
        </section>
      ))}
      <div className="flex flex-wrap gap-2">
        {onClose ? <Button onClick={onClose}>Done</Button> : <Link className={buttonClass()} to={`/office/learners/${result.enrolment.learnerId}`}>View learner</Link>}
        <Link className={buttonClass('secondary')} to={`/office/billing/${result.invoice.id}`}>View bill</Link>
      </div>
    </Card>
  )
}

interface FormProps {
  learner: LearnerSummary
  courses: Course[]
  enquiry?: Enquiry
  onClose?: () => void
  onBusyChange?: (pending: boolean) => void
}

function EnrolForm({ learner, courses, enquiry, onClose, onBusyChange }: FormProps) {
  const today = puneDate()
  const [saved, setSaved] = useState<{ result: EnrolmentResult; parent: boolean } | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const { register, watch, control, handleSubmit, setValue, setError, formState: { errors, isSubmitting } } = useForm<Values>({
    defaultValues: {
      learnerEmail: learner.email,
      dateOfBirth: learner.dateOfBirth ?? '',
      confirmAge: false,
      courseId: enquiry?.courseId?.toString() ?? '',
      lessonsPurchased: '1',
      vehicleType: enquiry?.vehicleType ?? 'car',
      wantsPickup: Boolean(enquiry?.pickupAddress),
      pickupAddress: enquiry?.pickupAddress || learner.address,
      wantsWomanInstructor: false,
      addParent: false,
      parent: { fullName: enquiry?.enquirerName ?? '', phone: enquiry?.enquirerPhone ?? '', email: '', paysForCourse: false },
      governmentFees: [],
    },
  })
  const fees = useFieldArray({ name: 'governmentFees', control })
  const values = watch()
  const age = ageOn(values.dateOfBirth, today)
  const course = courses.find((item) => item.id === Number(values.courseId))
  const pickup = Boolean(course?.includesPickup && values.wantsPickup)
  const count = course?.pricedPerLesson ? Number(values.lessonsPurchased) : course?.lessonsIncluded
  const cost = course && count && Number.isInteger(count) && count > 0 ? course.pricePaise * (course.pricedPerLesson ? count : 1) : 0
  const government = values.governmentFees.reduce((sum, fee) => sum + (toPaise(fee.amount) ?? 0), 0)

  useEffect(() => {
    if (!isSubmitting) form.current?.querySelector('[role="alert"], [aria-invalid="true"]')?.scrollIntoView({ block: 'center' })
  }, [isSubmitting])

  if (saved) return <Confirmation result={saved.result} parent={saved.parent} name={learner.fullName} onClose={onClose} />

  async function save(data: Values) {
    if (isSubmitting) return
    if (!course) return setError('courseId', { type: 'validate', message: 'Choose an available course' })
    const input: EnrolmentRequest = {
      courseId: course.id,
      dateOfBirth: data.dateOfBirth,
      learnerEmail: data.learnerEmail.trim().toLowerCase(),
      wantsWomanInstructor: data.wantsWomanInstructor,
      wantsPickup: pickup,
      pickupAddress: pickup ? data.pickupAddress.trim() : undefined,
      parent: data.addParent ? {
        fullName: data.parent.fullName.trim(),
        email: data.parent.email.trim().toLowerCase(),
        phone: data.parent.phone.trim() || undefined,
        paysForCourse: data.parent.paysForCourse,
      } : undefined,
      governmentFees: data.governmentFees.map(({ description, amount }) => ({ description: description.trim(), amountPaise: toPaise(amount)! })),
      ...(course.pricedPerLesson && { lessonsPurchased: Number(data.lessonsPurchased), vehicleType: data.vehicleType }),
    }
    onBusyChange?.(true)
    try {
      const result = await enrol(learner.id, enquiry?.id, course, input)
      setSaved({ result, parent: data.addParent })
    } catch (error) {
      if (applyServerErrors(error, setError, (path) => path.replace(/\.amountPaise$/, '.amount'))) return
      const code = errorCode(error)
      const field = code === 'LEARNER_EMAIL' ? 'learnerEmail' : code === 'BAD_COURSE' ? 'courseId' : 'root'
      setError(field, { type: 'server', message: errorMessage(error) })
    } finally {
      onBusyChange?.(false)
    }
  }

  return (
    <form ref={form} noValidate onSubmit={handleSubmit(save)} className="@container">
      <div className="grid items-start gap-5 @3xl:grid-cols-[minmax(0,1fr)_minmax(17rem,32%)]">
        <Card className="min-w-0 space-y-6">
          {errors.root?.message && <Alert tone="danger">{errors.root.message}</Alert>}
          <section className="space-y-4">
            <Heading icon={UserCircle} title="Learner details" />
            <div className="flex items-center gap-3">
              <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-50 font-bold text-brand-700">{initials(learner.fullName)}</span>
              <div className="min-w-0 wrap-anywhere">
                <p className="font-semibold text-gray-950">{learner.fullName}</p>
                <p className="text-sm text-gray-600">{learner.learnerCode} · {formatPhone(learner.phone)}</p>
              </div>
            </div>
            <div className="grid gap-4 @lg:grid-cols-2">
              <TextField label="Learner email" type="email" autoComplete="off" error={errors.learnerEmail?.message}
                {...register('learnerEmail', { required: 'Enter the learner’s sign-in email', pattern: emailPattern })} />
              <TextField label="Date of birth" type="date" max={today} error={errors.dateOfBirth?.message}
                hint={age === null ? undefined : `Age ${age} ${age === 1 ? 'year' : 'years'}`}
                {...register('dateOfBirth', {
                  required: 'Enter the learner’s date of birth',
                  validate: (birth) => ageOn(birth, today) !== null || 'Enter a valid birth date up to today',
                  onChange: () => setValue('confirmAge', false),
                })} />
            </div>
            {age !== null && age < 18 && (
              <div>
                <CheckboxField label="I confirm enrolment for a learner under 18" {...register('confirmAge', { required: 'Confirm the learner’s age before enrolling' })} />
                {errors.confirmAge && <p role="alert" className="mt-1 text-sm text-red-700">{errors.confirmAge.message}</p>}
              </div>
            )}
          </section>
          <section className="space-y-4 border-t border-gray-200 pt-5">
            <Heading icon={SteeringWheel} title="Course and preferences" />
            <SelectField label="Course" error={errors.courseId?.message} {...register('courseId', { required: 'Choose a course' })}>
              <option value="">Select a course</option>
              {courses.map((item) => (
                <option key={item.id} value={item.id}>{item.name} · {formatPaise(item.pricePaise)}{item.pricedPerLesson ? ' per lesson' : ''}</option>
              ))}
            </SelectField>
            {course?.pricedPerLesson && (
              <div className="grid gap-4 @lg:grid-cols-2">
                <ChoiceField label="Vehicle" choices={[...vehicles]} input={register('vehicleType', { required: 'Choose a vehicle' })} error={errors.vehicleType?.message} />
                <TextField label="Number of lessons" type="number" min="1" step="1" inputMode="numeric" error={errors.lessonsPurchased?.message}
                  {...register('lessonsPurchased', {
                    validate: (value) => /^\d+$/.test(value) && Number(value) > 0 && Number(value) * course.pricePaise <= 2147483647 || 'Enter a valid number of lessons',
                  })} />
              </div>
            )}
            <div className="grid gap-2 @lg:grid-cols-2">
              <CheckboxField label="Woman instructor" {...register('wantsWomanInstructor')} />
              {course?.includesPickup && <CheckboxField label="Pick up from home" {...register('wantsPickup')} />}
            </div>
            {pickup && (
              <TextField label="Pick-up address" hint={enquiry?.pickupTimeNote || undefined} error={errors.pickupAddress?.message}
                {...register('pickupAddress', { validate: (value) => Boolean(value.trim()) || 'Enter a pick-up address' })} />
            )}
          </section>
          <section className="space-y-4 border-t border-gray-200 pt-5">
            <CheckboxField label="Link a parent account" hint="Give a parent read-only access to this learner’s progress." {...register('addParent')} />
            {values.addParent && (
              <div className="grid gap-4 @lg:grid-cols-2">
                <TextField label="Parent name" error={errors.parent?.fullName?.message}
                  {...register('parent.fullName', { validate: (value) => Boolean(value.trim()) || 'Enter the parent’s name' })} />
                <TextField label="Parent email" type="email" autoComplete="off" error={errors.parent?.email?.message}
                  {...register('parent.email', {
                    required: 'Enter the parent’s sign-in email',
                    pattern: emailPattern,
                    validate: (value, data) => value.trim().toLowerCase() !== data.learnerEmail.trim().toLowerCase() || 'Use a different email for the parent',
                  })} />
                <TextField label="Parent phone (optional)" type="tel" autoComplete="off" error={errors.parent?.phone?.message} {...register('parent.phone')} />
                <CheckboxField className="@lg:col-span-2" label="Parent pays for the course" hint="Also allow this parent to view the learner’s bills and outstanding balance." {...register('parent.paysForCourse')} />
              </div>
            )}
          </section>
          <section className="space-y-4 border-t border-gray-200 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-gray-950">Government fees</h2>
              <Button variant="secondary" size="sm" onClick={() => fees.append({ description: '', amount: '' })}>
                <Plus aria-hidden /> Add fee
              </Button>
            </div>
            {fees.fields.map((fee, index) => (
              <div key={fee.id} className="grid items-start gap-3 @lg:grid-cols-[minmax(0,1fr)_8rem_auto]">
                <TextField label="Description" error={errors.governmentFees?.[index]?.description?.message}
                  {...register(`governmentFees.${index}.description`, { validate: (value) => Boolean(value.trim()) || 'Enter the fee description' })} />
                <TextField label="Amount (₹)" inputMode="decimal" error={errors.governmentFees?.[index]?.amount?.message}
                  {...register(`governmentFees.${index}.amount`, { validate: (value) => toPaise(value) !== null || 'Enter a positive amount with up to 2 decimal places' })} />
                <Button variant="ghost" className="justify-self-end text-red-700 @lg:mt-[1.9rem]" onClick={() => fees.remove(index)}>
                  <Trash aria-hidden /> Remove
                </Button>
              </div>
            ))}
          </section>
        </Card>

        <Card className="min-w-0 space-y-5 @3xl:sticky @3xl:top-24">
          <Heading icon={Receipt} title="Bill summary" />
          {course ? (
            <div className="rounded-xl bg-brand-50 p-4">
              <p className="font-semibold text-brand-950">{course.name}</p>
              <p className="mt-1 text-sm text-brand-800">{count || '–'} {count === 1 ? 'lesson' : 'lessons'} · {course.lessonMinutes} min each</p>
            </div>
          ) : <p className="text-sm text-gray-600">Choose a course to see the total.</p>}
          <dl className="space-y-3 text-[15px] tabular-nums">
            <div className="flex flex-wrap justify-between gap-2"><dt>Course incl. GST</dt><dd>{formatPaise(cost)}</dd></div>
            <div className="flex flex-wrap justify-between gap-2"><dt>Government fees</dt><dd>{formatPaise(government)}</dd></div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-gray-200 pt-4 font-semibold text-gray-950">
              <dt>Total</dt><dd className="text-2xl font-bold" aria-live="polite">{formatPaise(cost + government)}</dd>
            </div>
          </dl>
          <Button block type="submit" loading={isSubmitting}>{enquiry ? 'Confirm enrolment' : 'Add course'}</Button>
        </Card>
      </div>
    </form>
  )
}

export function FurtherCourse({ learner, onClose }: { learner: LearnerSummary; onClose: () => void }) {
  const courses = useLoad(getCourses, [])
  const [busy, setBusy] = useState(false)
  return (
    <Sheet open busy={busy} title="Add a course" onClose={onClose}>
      {courses.error ? <Alert tone="danger">{courses.error}</Alert>
        : courses.data ? <EnrolForm learner={learner} courses={courses.data} onClose={onClose} onBusyChange={setBusy} />
        : <PageSpinner label="Loading courses" />}
    </Sheet>
  )
}

export default function EnrolPage() {
  const id = Number(useParams().enquiryId)
  const { data, error, loading, reload } = useLoad(() => Promise.all([getEnquiryForEnrolment(id), getCourses()]), [id])
  const [enquiry, courses] = data ?? []
  return (
    <>
      <Link to="/office/enquiries" className="mb-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
        <ArrowLeft aria-hidden /> Back to enquiries
      </Link>
      <PageHeader title="Enrol learner" />
      {loading ? <PageSpinner label="Loading enquiry" /> : error || !enquiry || !courses ? (
        <Alert tone="danger">
          <p>{error ?? 'Unable to find this enquiry.'}</p>
          <Button variant="secondary" size="sm" className="mt-2" onClick={reload}>Try again</Button>
        </Alert>
      ) : enquiry.status === 'enrolled' || enquiry.status === 'closed' ? (
        <Alert title={enquiry.status === 'closed' ? 'Enquiry closed' : 'Already enrolled'}>
          <Link className="font-semibold underline" to={`/office/learners/${enquiry.learner.id}`}>View {enquiry.learner.fullName}’s profile</Link>
        </Alert>
      ) : <EnrolForm key={enquiry.id} learner={enquiry.learner} courses={courses} enquiry={enquiry} />}
    </>
  )
}
