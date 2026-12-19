import { ChartLineUp, Desk, HandHeart, SteeringWheel, Student, type Icon } from '@phosphor-icons/react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { errorMessage } from '../api/client'
import { sampleEnabled } from '../api/sample'
import { SAMPLE_USERS } from '../api/sample-data'
import { useAuth } from '../auth/context'
import { Logo } from '../components/Logo'
import { Alert, Button, TextField } from '../components/ui'
import { applyServerErrors } from '../lib/forms'
import { HOME, ROLE_LABEL } from '../navigation'
import type { Role } from '../types'

interface LoginForm {
  email: string
  password: string
}

const ROLE_ICON: Record<Role, Icon> = { owner: ChartLineUp, office: Desk, instructor: SteeringWheel, learner: Student, parent: HandHeart }

export default function LoginPage() {
  const { user, ready, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ defaultValues: { email: '', password: '' } })

  if (ready && user) return <Navigate to={HOME[user.role]} replace />

  async function submit({ email, password }: LoginForm) {
    setFormError(null)
    try {
      const signedIn = await signIn(email, password)
      const from = (location.state as { from?: string } | null)?.from
      navigate(from ?? HOME[signedIn.role], { replace: true })
    } catch (error) {
      if (!applyServerErrors(error, setError)) setFormError(errorMessage(error))
    }
  }

  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <aside className="relative hidden overflow-hidden bg-brand-900 p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_0%_0%,rgb(45_132_97/0.5),transparent_70%)]" aria-hidden />
        <div className="pointer-events-none absolute inset-y-0 right-[18%] w-1 bg-[repeating-linear-gradient(to_bottom,rgb(255_255_255/0.2)_0_44px,transparent_44px_84px)]" aria-hidden />
        <div className="pointer-events-none absolute inset-y-0 right-[calc(18%+7rem)] w-px bg-white/10" aria-hidden />
        <div className="relative">
          <Logo onDark subtitle />
        </div>
        <div className="relative max-w-md pb-6">
          <h2 className="font-display text-[2.75rem] leading-[1.05] font-semibold tracking-[-0.015em]">Every learner, from first call to licence.</h2>
          <p className="mt-4 max-w-sm text-[17px] leading-relaxed text-brand-100/85">Enquiries, lessons, licences, fleet and fees for the whole school, in one place.</p>
        </div>
      </aside>

      <main className="flex flex-col justify-center px-5 py-10 sm:px-10">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-10 lg:hidden">
            <Logo subtitle />
          </div>
          <h1 className="font-display text-[2rem] leading-tight font-semibold tracking-[-0.01em] text-gray-950">Sign in</h1>
          <p className="mt-1 text-[15px] text-gray-600">Use the email and password the office gave you.</p>

          <form onSubmit={handleSubmit(submit)} noValidate className="mt-7 space-y-4">
            {formError && <Alert tone="danger">{formError}</Alert>}
            <TextField label="Email" type="email" autoComplete="username" inputMode="email" error={errors.email?.message} {...register('email', { required: 'Enter your email' })} />
            <TextField label="Password" type="password" autoComplete="current-password" error={errors.password?.message} {...register('password', { required: 'Enter your password' })} />
            <Button type="submit" block size="lg" loading={isSubmitting} className="mt-2">
              Sign in
            </Button>
          </form>

          {sampleEnabled && (
            <section className="mt-10 border-t border-gray-200 pt-6" aria-labelledby="sample-logins">
              <h2 id="sample-logins" className="text-[15px] font-semibold text-gray-900">
                Try a role with sample data
              </h2>
              <p className="mt-0.5 text-sm text-gray-600">For use while the server has no sign-in yet.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {SAMPLE_USERS.map((sample) => {
                  const IconFor = ROLE_ICON[sample.role]
                  return (
                    <button
                      key={sample.id}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => submit({ email: sample.email, password: 'sample' })}
                      className="flex h-11 items-center gap-2 rounded-lg bg-white px-3 text-[15px] font-medium text-gray-800 shadow-xs ring-1 ring-gray-300 ring-inset transition-[background-color,box-shadow,transform] duration-150 ease-snappy hover:bg-gray-50 hover:ring-gray-400 active:translate-y-px disabled:opacity-50"
                    >
                      <IconFor className="size-5 shrink-0 text-brand-700" aria-hidden />
                      {ROLE_LABEL[sample.role]}
                    </button>
                  )
                })}
              </div>
            </section>
          )}
        </div>
      </main>
    </div>
  )
}
