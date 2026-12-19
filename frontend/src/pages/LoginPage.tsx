import {
  ArrowRight, Buildings, ChartLineUp, EnvelopeSimple, Eye, EyeSlash, HandHeart, LockKey,
  MapPin, SteeringWheel, Student, type Icon,
} from '@phosphor-icons/react'
import { useState, type FormEvent } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation } from 'react-router-dom'
import { errorCode, errorMessage } from '../api/client'
import { sampleEnabled } from '../api/sample'
import { SAMPLE_USERS } from '../api/sample-data'
import road from '../assets/ghats.webp'
import { useAuth } from '../auth/context'
import { Logo } from '../components/Logo'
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

function SchoolBanner() {
  return (
    <header className="school-banner">
      <img src={road} alt="" fetchPriority="high" className="school-road" />
      <div className="relative flex items-center justify-between gap-4">
        <Logo large />
        <span className="flex items-center gap-1.5 text-sm leading-none font-semibold whitespace-nowrap text-gray-800 sm:text-[15px]">
          <MapPin weight="fill" className="size-[1.125rem] text-brand-700" aria-hidden />
          Pune, India
        </span>
      </div>
      <p className="school-headline hidden font-display font-bold tracking-[-0.045em] text-gray-950 lg:block">
        From first lesson<br />
        <span className="text-brand-700">to licence.</span>
      </p>
    </header>
  )
}

export default function LoginPage() {
  const { user, ready, signIn } = useAuth()
  const location = useLocation()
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
  if (user) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from ?? HOME[user.role]} replace />
  }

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
    <div className="grid min-h-dvh items-center bg-white">
      <div className="mx-auto grid w-full grid-rows-[auto_1fr] lg:min-h-[clamp(40rem,100dvh,76vw)] lg:max-w-[clamp(72rem,198dvh,112rem)] lg:grid-cols-[min(50%,max(33rem,86dvh))_1fr] lg:grid-rows-1 lg:p-5">
        <SchoolBanner />
        <main className="flex items-center justify-center px-5 py-8 lg:px-12 lg:py-12">
          <div className="w-full max-w-[27rem] animate-rise">
            <h1 className="text-[2.125rem] leading-[1.08] font-bold tracking-[-0.04em] text-gray-950 sm:text-[2.75rem]">Welcome back</h1>
            <p className="mt-2.5 text-base text-gray-600 sm:text-[1.0625rem]">Sign in to your driving school account.</p>

            <form onSubmit={submitForm} noValidate className="mt-7 grid gap-5 sm:mt-9">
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
              <section className="mt-9 sm:mt-11" aria-labelledby="sample-logins">
                <h2 id="sample-logins" className="flex items-center gap-4 text-sm font-medium tracking-normal text-gray-600 before:h-px before:flex-1 before:bg-gray-200 after:h-px after:flex-1 after:bg-gray-200">
                  {seededAccounts ? 'Fill in a demo email' : 'Try a demo account'}
                </h2>
                <div className="mt-5 grid grid-cols-5 gap-1.5 sm:gap-2.5">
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
                        className="flex min-h-19 flex-col items-center justify-center gap-2 rounded-xl text-[0.75rem] font-semibold text-gray-800 ring-1 ring-gray-200 ring-inset transition duration-200 hover:-translate-y-0.5 hover:bg-brand-50 hover:text-brand-800 hover:ring-brand-300 active:translate-y-0 disabled:opacity-60 sm:min-h-21 sm:text-sm aria-pressed:bg-brand-50 aria-pressed:ring-brand-500"
                      >
                        {sampleRole === sample.role ? <Spinner className="size-6" /> : <IconFor weight="duotone" className="size-6 text-brand-600" aria-hidden />}
                        {ROLE_LABEL[sample.role]}
                      </button>
                    )
                  })}
                </div>
              </section>
            ) : (
              <p className="mt-8 text-center text-[15px] text-gray-600">Need login details? Contact the school office.</p>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}
