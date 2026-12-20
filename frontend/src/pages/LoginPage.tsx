import {
  ArrowRight, Buildings, ChartLineUp, EnvelopeSimple, Eye, EyeSlash, HandHeart, LockKey,
  SteeringWheel, Student, type Icon,
} from '@phosphor-icons/react'
import { useState, type FormEvent } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation } from 'react-router-dom'
import { errorCode, errorMessage } from '../api/client'
import { sampleEnabled } from '../api/sample'
import { SAMPLE_USERS } from '../api/sample-data'
import { useAuth } from '../auth/context'
import SchoolLanding from './SchoolLanding'
import { Alert, Button, PageSpinner, Spinner, TextField } from '../components/ui'
import { applyServerErrors } from '../lib/forms'
import { HOME, ROLE_LABEL } from '../navigation'
import type { Role } from '../types'

// These shortcuts select database accounts on local development servers only.
// Authentication still goes through the normal password check.
const seededAccounts = import.meta.env.DEV && import.meta.env.VITE_SEEDED_ACCOUNTS === 'true' && !sampleEnabled

interface LoginForm {
  email: string
  password: string
}

const ROLE_ICON: Record<Role, Icon> = { owner: ChartLineUp, office: Buildings, instructor: SteeringWheel, learner: Student, parent: HandHeart }

export default function LoginPage() {
  const { user, ready, signIn } = useAuth()
  const location = useLocation()
  // Following a section link replaces location.state, so keep the original destination.
  const [from] = useState<string | undefined>(() => location.state?.from)
  const [formError, setFormError] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [sampleRole, setSampleRole] = useState<Role | null>(null)
  const {
    register,
    resetField,
    setFocus,
    setValue,
    watch,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ defaultValues: { email: '', password: '' } })

  const selectedAddress = watch('email')

  if (!ready) return <PageSpinner />
  if (user) return <Navigate to={from ?? HOME[user.role]} replace />

  const busy = isSubmitting || sampleRole !== null

  function chooseAccount(address: string) {
    setFormError(null)
    setShowPassword(false)
    setValue('email', address, { shouldValidate: true })
    resetField('password')
    setFocus('password')
  }

  function submitForm(event: FormEvent<HTMLFormElement>) {
    // Password managers can fill an input without dispatching a change event.
    const fields = new FormData(event.currentTarget)
    setValue('email', String(fields.get('email') ?? ''))
    setValue('password', String(fields.get('password') ?? ''))
    return handleSubmit(data => submit(data))(event)
  }

  async function submit({ email, password }: LoginForm, role?: Role) {
    if (busy) return
    if (role) setSampleRole(role)
    setFormError(null)
    try {
      await signIn(email, password, !!role)
      window.scrollTo({ top: 0, behavior: 'instant' })
    } catch (error) {
      if (seededAccounts && errorCode(error) === 'BAD_CREDENTIALS') {
        setFormError('Check your email and password. If your browser filled in a password, replace it with the current one for this account.')
        setFocus('password', { shouldSelect: true })
      } else if (!applyServerErrors(error, setError)) {
        setFormError(errorMessage(error))
      }
    } finally {
      setSampleRole(null)
    }
  }

  return (
    <SchoolLanding>
      <h2 id="login-heading">Welcome back</h2>
      <p className="mt-2.5 text-base text-gray-600 sm:text-[1.0625rem]">Sign in to your driving school account.</p>

      <form onSubmit={submitForm} noValidate className="mt-5 grid gap-3.5 sm:mt-7 sm:gap-5">
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField
          label="Email address"
          type="email"
          placeholder="you@example.com"
          icon={EnvelopeSimple}
          autoComplete="username"
          inputMode="email"
          error={errors.email?.message}
          {...register('email', {
            required: 'Enter your email address',
            pattern: { value: /^[^\s@]+@[^\s@]+$/, message: 'Enter a valid email address' },
          })}
        />
        <TextField
          label="Password"
          type={showPassword ? 'text' : 'password'}
          placeholder="Enter your password"
          icon={LockKey}
          autoComplete="current-password"
          error={errors.password?.message}
          trailing={
            <button
              type="button"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword(!showPassword)}
              className="grid size-11 place-items-center rounded-lg text-gray-500 transition-colors hover:bg-brand-50 hover:text-brand-700"
            >
              {showPassword ? <EyeSlash size={21} aria-hidden /> : <Eye size={21} aria-hidden />}
            </button>
          }
          {...register('password', { required: 'Enter your password' })}
        />
        <Button type="submit" block size="lg" loading={isSubmitting} disabled={busy} className="group mt-1.5">
          {isSubmitting ? 'Signing in…' : 'Sign in'}
          {!isSubmitting && <ArrowRight weight="bold" size={19} className="transition-transform group-hover:translate-x-1" aria-hidden />}
        </Button>
      </form>

      {sampleEnabled || seededAccounts ? (
        <section className="mt-6 sm:mt-8" aria-labelledby="sample-logins">
          <h3 id="sample-logins" className="flex items-center gap-4 text-sm font-medium tracking-normal text-gray-600 before:h-px before:flex-1 before:bg-gray-200 after:h-px after:flex-1 after:bg-gray-200">
            {seededAccounts ? 'Fill in a demo email' : 'Try a demo account'}
          </h3>
          <div className="mt-4 grid grid-cols-[1fr_1fr_1.3fr_1fr_1fr] gap-1.5 sm:gap-2">
            {SAMPLE_USERS.map((sample) => {
              const IconFor = ROLE_ICON[sample.role]
              const address = sample.role === 'instructor' ? 'instructor1@firstgear.demo' : sample.email
              return (
                <button
                  key={sample.id}
                  type="button"
                  disabled={busy}
                  aria-busy={sampleRole === sample.role || undefined}
                  aria-pressed={seededAccounts ? selectedAddress === address : undefined}
                  onClick={() => seededAccounts
                    ? chooseAccount(address)
                    : submit({ email: sample.email, password: '' }, sample.role)}
                  className="flex min-h-16 flex-col items-center justify-center gap-2 rounded-xl text-[0.75rem] max-[360px]:text-[0.6875rem] font-semibold text-gray-800 ring-1 ring-gray-200 ring-inset transition duration-200 hover:-translate-y-0.5 hover:bg-brand-50 hover:text-brand-800 hover:ring-brand-300 active:translate-y-0 disabled:opacity-60 sm:min-h-19 sm:text-[0.8125rem] aria-pressed:bg-brand-50 aria-pressed:ring-brand-500"
                >
                  {sampleRole === sample.role ? <Spinner className="size-6" /> : <IconFor weight="duotone" className="size-[1.375rem] text-brand-600" aria-hidden />}
                  {ROLE_LABEL[sample.role]}
                </button>
              )
            })}
          </div>
        </section>
      ) : (
        <p className="mt-8 text-center text-[15px] text-gray-600">Need login details? Contact the school office.</p>
      )}
    </SchoolLanding>
  )
}
