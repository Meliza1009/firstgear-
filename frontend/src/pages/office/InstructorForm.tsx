import { Clock, UserCircle } from '@phosphor-icons/react'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { errorCode, errorMessage } from '../../api/client'
import { saveInstructor, type Instructor, type InstructorInput } from '../../api/shifts'
import { Alert, Button, CheckboxField, Sheet, TextField, useToast } from '../../components/ui'
import { applyServerErrors } from '../../lib/forms'

interface Props {
  instructor?: Instructor
  onClose: () => void
  onSaved: () => void
}

type Fields = Omit<InstructorInput, 'hourlyRatePaise' | 'email' | 'phone'> & {
  email: string
  phone: string
  rate: string
}

function hourlyPaise(rate: string) {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(rate.trim())
  if (!match) return null
  const paise = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
  return paise <= 2147483647 ? paise : null
}

export default function InstructorForm({ instructor, onClose, onSaved }: Props) {
  const toast = useToast()
  const form = useRef<HTMLFormElement>(null)
  const [login, setLogin] = useState<{ email: string; temporaryPassword: string } | null>(null)
  const [problem, setProblem] = useState('')
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<Fields>({
    defaultValues: {
      fullName: instructor?.fullName ?? '',
      email: instructor?.email ?? '',
      phone: instructor?.phone ?? '',
      isWoman: instructor?.isWoman ?? false,
      worksMorning: instructor?.worksMorning ?? true,
      worksEvening: instructor?.worksEvening ?? false,
      isActive: instructor?.isActive ?? true,
      rate: instructor?.hourlyRatePaise == null ? '' : (instructor.hourlyRatePaise / 100).toFixed(2),
    },
  })

  useEffect(() => {
    if (!isSubmitting) form.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center' })
  }, [isSubmitting])

  async function submit(values: Fields) {
    setProblem('')
    const email = values.email.trim().toLowerCase()
    const phone = values.phone.trim()
    const input: InstructorInput = {
      fullName: values.fullName.trim(),
      ...(email && { email }),
      ...(phone || instructor?.phone != null ? { phone } : {}),
      isWoman: values.isWoman,
      worksMorning: values.worksMorning,
      worksEvening: values.worksEvening,
      hourlyRatePaise: hourlyPaise(values.rate)!,
      ...(instructor && { isActive: values.isActive }),
    }
    try {
      const result = await saveInstructor(input, instructor?.id)
      if (result?.temporaryPassword) {
        setLogin({ email, temporaryPassword: result.temporaryPassword })
      } else {
        toast.success(instructor ? 'Instructor updated' : 'Instructor added')
        onSaved()
      }
    } catch (error) {
      if (errorCode(error) === 'EMAIL_IN_USE') {
        setError('email', { type: 'server', message: 'An account already uses this email address.' }, { shouldFocus: true })
      } else if (!applyServerErrors(error, setError, (path) => path === 'hourlyRatePaise' ? 'rate' : path)) {
        setProblem(errorMessage(error))
      }
    }
  }

  if (login) {
    return (
      <Sheet open title="Instructor added" onClose={onSaved} footer={<Button onClick={onSaved}>Done</Button>}>
        <Alert tone="warning" title="This password appears only once">
          Give the instructor their sign-in details before closing this panel.
        </Alert>
        <dl className="mt-5 space-y-1 rounded-xl bg-gray-50 p-5 wrap-anywhere">
          <dt className="text-sm text-gray-600">Email address</dt>
          <dd className="font-semibold text-gray-950 select-all">{login.email}</dd>
          <dt className="pt-3 text-sm text-gray-600">Temporary password</dt>
          <dd className="font-mono text-gray-950 select-all">{login.temporaryPassword}</dd>
        </dl>
      </Sheet>
    )
  }

  return (
    <Sheet
      open
      busy={isSubmitting}
      title={instructor ? 'Edit instructor' : 'Add instructor'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancel</Button>
          <Button type="submit" form="instructor-form" loading={isSubmitting}>{instructor ? 'Save changes' : 'Add instructor'}</Button>
        </>
      }
    >
      <form ref={form} id="instructor-form" className="space-y-7" onSubmit={handleSubmit(submit)} noValidate>
        {problem && <Alert tone="danger">{problem}</Alert>}
        <section className="space-y-4">
          <h3 className="flex items-center gap-2 text-lg font-semibold text-gray-950">
            <UserCircle size={22} weight="duotone" className="text-brand-600" aria-hidden />
            Instructor details
          </h3>
          <TextField label="Full name" autoComplete="off" error={errors.fullName?.message}
            {...register('fullName', { validate: (name) => !!name.trim() || 'Enter the instructor’s name' })} />
          <TextField label="Email address" type="email" autoComplete="off" error={errors.email?.message}
            hint={instructor && !instructor.email ? 'Leave blank to keep the current sign-in email.' : 'The instructor uses this email to sign in.'}
            {...register('email', {
              required: !instructor || !!instructor.email ? 'Enter a sign-in email' : false,
              pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email address' },
            })} />
          <TextField label="Phone (optional)" type="tel" autoComplete="off" error={errors.phone?.message}
            hint={instructor && instructor.phone == null ? 'Leave blank to keep the current phone number.' : undefined}
            {...register('phone', { validate: (value) => !value.trim() || /^\+?\d{10,15}$/.test(value.replace(/\s/g, '')) || 'Enter 10 to 15 digits' })} />
          <CheckboxField label="Woman instructor" hint="Can take bookings that request a woman instructor." {...register('isWoman')} />
          {errors.isWoman && <p role="alert" className="text-sm text-red-700">{errors.isWoman.message}</p>}
        </section>

        <section className="space-y-4 border-t border-gray-200 pt-6">
          <h3 className="flex items-center gap-2 text-lg font-semibold text-gray-950">
            <Clock size={22} weight="duotone" className="text-brand-600" aria-hidden />
            Shifts and pay
          </h3>
          <fieldset>
            <legend className="mb-2 text-[15px] font-semibold">Regular shifts</legend>
            <div className="grid grid-cols-2 gap-2">
              <CheckboxField label="Morning" {...register('worksMorning', { validate: (morning, fields) => morning || fields.worksEvening || 'Choose at least one shift' })} />
              <CheckboxField label="Evening" {...register('worksEvening', { deps: 'worksMorning' })} />
            </div>
            {(errors.worksMorning || errors.worksEvening) && (
              <p role="alert" className="mt-2 text-sm text-red-700">{errors.worksMorning?.message ?? errors.worksEvening?.message}</p>
            )}
          </fieldset>
          <TextField label="Hourly rate (₹)" inputMode="decimal" error={errors.rate?.message}
            {...register('rate', {
              required: 'Enter the hourly rate',
              validate: (value) => hourlyPaise(value) !== null || 'Enter a rate from ₹0 to ₹21,474,836.47 with up to two decimal places',
            })} />
          {instructor && (
            <CheckboxField label="Active instructor" hint="Inactive instructors cannot sign in or receive new bookings." {...register('isActive')} />
          )}
          {errors.isActive && <p role="alert" className="text-sm text-red-700">{errors.isActive.message}</p>}
        </section>
      </form>
    </Sheet>
  )
}
