import { Alarm, CalendarCheck, Clock, CurrencyInr, type Icon } from '@phosphor-icons/react'
import { useForm } from 'react-hook-form'
import { apiError, errorMessage } from '../../api/client'
import { isDemoSession } from '../../api/sample'
import { loadSchoolSettings, updateCoursePrice, updateSetting, type Shift } from '../../api/settings'
import { Alert, Button, Card, PageHeader, Skeleton, TextField, useToast } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'

interface Field {
  key: string
  label: string
  initial: string
  min?: number
  max?: number
  priceFor?: number
  scaled?: boolean
  time?: boolean
}

interface Group {
  title: string
  icon: Icon
  description: string
  fields: Field[]
}

type FormValues = Record<string, string>

function sections({ values, prices }: Awaited<ReturnType<typeof loadSchoolSettings>>): Group[] {
  const number = (key: string, label: string, min: number, max: number, scaled = false): Field => ({
    key, label, min, max, scaled,
    initial: values[key] == null ? '' : String(Number(values[key]) / (scaled ? 100 : 1)),
  })
  const shift = (key: string, label: string): Field[] => {
    const hours = values[key] as Shift | undefined
    return [
      { key: key + '_start', label: label + ' start', initial: hours?.start ?? '', time: true },
      { key: key + '_end', label: label + ' end', initial: hours?.end ?? '', time: true },
    ]
  }
  return [
    {
      title: 'Prices and GST',
      icon: CurrencyInr,
      description: 'Prices include GST. Existing bills stay the same.',
      fields: [
        ...prices.map(course => ({
          key: 'course_' + course.id,
          label: course.name + (course.pricedPerLesson ? ' per lesson (₹)' : ' (₹)'),
          priceFor: course.id,
          initial: String(course.pricePaise / 100),
          scaled: true,
          min: 0.01,
          max: 21474836.47,
        })),
        number('extra_lesson_price_paise', 'Extra lesson (₹)', 0.01, 21474836.47, true),
        number('gst_rate_bp', 'GST rate (%)', 0, 100, true),
      ],
    },
    {
      title: 'School hours',
      icon: Clock,
      description: 'Enter opening hours and instructor shifts in Pune time.',
      fields: [
        { key: 'opening_time', label: 'School opens', initial: String(values.opening_time ?? ''), time: true },
        { key: 'closing_time', label: 'School closes', initial: String(values.closing_time ?? ''), time: true },
        ...shift('morning_shift', 'Morning shift'),
        ...shift('evening_shift', 'Evening shift'),
      ],
    },
    {
      title: 'Bookings',
      icon: CalendarCheck,
      description: 'Allow time for travel before and after a home pick-up.',
      fields: [
        number('slot_step_minutes', 'Start interval (min)', 1, 120),
        number('pickup_gap_minutes', 'Pick-up gap (min)', 0, 240),
        number('late_cancel_hours', 'Late cancellation (hours)', 0, 168),
        number('test_block_minutes', 'Driving test (min)', 1, 1440),
      ],
    },
    {
      title: 'Practice and reminders',
      icon: Alarm,
      description: 'Choose when to send reminders ahead of expiry.',
      fields: [
        number('quiz_question_count', 'Questions per test', 1, 100),
        number('quiz_ready_percent', 'Pass mark (%)', 1, 100),
        number('licence_reminder_days', 'Learner licence (days)', 0, 365),
        number('vehicle_reminder_days', 'Vehicle papers (days)', 0, 365),
      ],
    },
  ]
}

function checkInput(field: Field, input: string, values: FormValues) {
  if (field.time) {
    if (field.key === 'closing_time' && input <= values.opening_time) return 'Choose a time after opening.'
    if (field.key.endsWith('_end') && input <= values[field.key.replace('_end', '_start')]) return 'Choose a time after the shift starts.'
    return true
  }
  if (field.scaled ? !/^\d+(\.\d{1,2})?$/.test(input) : !/^\d+$/.test(input)) {
    return field.scaled ? 'Use up to two decimal places.' : 'Enter a whole number.'
  }
  if ((field.min !== undefined && Number(input) < field.min) || (field.max !== undefined && Number(input) > field.max)) return `Enter a value between ${field.min} and ${field.max}.`
  return true
}

function SettingsGroup({ title, icon: IconFor, description, fields }: Group) {
  const toast = useToast()
  const { register, reset, resetField, setError, handleSubmit, formState: { errors, dirtyFields, isDirty, isSubmitting, defaultValues } } =
    useForm<FormValues>({ defaultValues: Object.fromEntries(fields.map(field => [field.key, field.initial])) })

  const save = handleSubmit(async values => {
    let saved = 0
    // Settings are saved one key at a time. Only clear changes the server accepted.
    // Moving the whole day later may require extending closing time first.
    const pending = values.opening_time && values.opening_time >= (defaultValues?.closing_time ?? '')
      ? fields.toSorted((a, b) => Number(b.key === 'closing_time') - Number(a.key === 'closing_time'))
      : fields
    for (const field of pending) {
      const { key } = field
      const isShift = key.endsWith('_shift_start')
      const end = key.replace('_start', '_end')
      if (key.endsWith('_shift_end') || (!dirtyFields[key] && !(isShift && dirtyFields[end]))) continue
      try {
        if (isShift) {
          await updateSetting(key.replace('_start', ''), { start: values[key], end: values[end] })
          resetField(end, { defaultValue: values[end] })
        } else if (field.priceFor !== undefined) {
          await updateCoursePrice(field.priceFor, Math.round(Number(values[key]) * 100))
        } else {
          const value = field.time ? values[key] : Math.round(Number(values[key]) * (field.scaled ? 100 : 1))
          await updateSetting(key, value)
        }
        resetField(key, { defaultValue: values[key] })
        saved++
      } catch (error) {
        const issue = apiError(error)?.details
        const message = Array.isArray(issue) && issue[0]?.message ? issue[0].message : errorMessage(error)
        setError(key, { message }, { shouldFocus: true })
        if (saved) toast.error('Some changes were saved. Check the remaining fields.')
        return
      }
    }
    toast.success(`${title} saved`)
  })

  return (
    <Card className="flex flex-col">
      <div className="mb-5 flex items-start gap-3.5">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <IconFor size={24} weight="duotone" aria-hidden />
        </span>
        <div>
          <h2 className="text-xl font-bold text-gray-950">{title}</h2>
          <p className="mt-1 text-[15px] leading-snug text-gray-600">{description}</p>
        </div>
      </div>
      <form className="flex flex-1 flex-col" aria-label={title} onSubmit={save} noValidate>
        <fieldset disabled={isSubmitting} className="mb-5 grid min-w-0 flex-1 content-start gap-4 min-[440px]:grid-cols-2">
          {fields.map(field => (
            <TextField key={field.key} className="min-w-0" label={field.label} type={field.time ? 'time' : 'text'}
              inputMode={field.time ? undefined : field.scaled ? 'decimal' : 'numeric'}
              autoComplete="off" error={errors[field.key]?.message}
              {...register(field.key, {
                required: 'Enter a value.',
                validate: (input, values) => checkInput(field, input, values),
              })} />
          ))}
        </fieldset>
        <div className="flex items-center justify-end gap-2 border-t border-gray-200 pt-4">
          {isDirty && <Button variant="ghost" disabled={isSubmitting} onClick={() => reset()}>Discard</Button>}
          <Button type="submit" disabled={!isDirty} loading={isSubmitting}>Save changes</Button>
        </div>
      </form>
    </Card>
  )
}

export default function SettingsPage() {
  const result = useLoad(loadSchoolSettings, [])
  return (
    <>
      <PageHeader title="School settings" description="Save changes in each section to update the school’s defaults." />
      {isDemoSession() && <Alert className="mb-5">Demo changes last until you reload this tab.</Alert>}
      {result.error ? (
        <Alert tone="danger" title="Could not load school settings">
          <p>{result.error}</p>
          <Button className="mt-3" variant="secondary" onClick={result.reload}>Try again</Button>
        </Alert>
      ) : (
        <div className="grid animate-rise gap-5 xl:grid-cols-2">
          {result.data ? sections(result.data).map(group => <SettingsGroup key={group.title} {...group} />) : (
            <div role="status" aria-label="Loading settings" className="col-span-full grid gap-5 xl:grid-cols-2">
              <Skeleton className="h-96 rounded-2xl" />
              <Skeleton className="h-96 rounded-2xl" />
            </div>
          )}
        </div>
      )}
    </>
  )
}
