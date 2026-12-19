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

interface LoginForm {
  email: string
  password: string
}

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
    <main className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <Logo />
          <h1 className="mt-4 text-2xl font-semibold text-slate-900">Sign in</h1>
          <p className="mt-1 text-sm text-slate-600">Use the email and password the office gave you.</p>
        </div>

        <form onSubmit={handleSubmit(submit)} noValidate className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          {formError && <Alert tone="danger">{formError}</Alert>}
          <TextField
            label="Email"
            type="email"
            autoComplete="username"
            inputMode="email"
            error={errors.email?.message}
            {...register('email', { required: 'Enter your email' })}
          />
          <TextField
            label="Password"
            type="password"
            autoComplete="current-password"
            error={errors.password?.message}
            {...register('password', { required: 'Enter your password' })}
          />
          <Button type="submit" block size="lg" loading={isSubmitting}>
            Sign in
          </Button>
        </form>

        {sampleEnabled && (
          <div className="mt-5 rounded-2xl border border-dashed border-slate-300 p-4">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Sample logins</p>
            <p className="mt-1 text-xs text-slate-500">Used only while the server has no sign-in yet.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {SAMPLE_USERS.map((sample) => (
                <Button key={sample.id} variant="secondary" size="sm" disabled={isSubmitting} onClick={() => submit({ email: sample.email, password: 'sample' })}>
                  {ROLE_LABEL[sample.role]}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  )
}
