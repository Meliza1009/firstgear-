import { ArrowLeft, Eye, EyeSlash, LockKey } from '@phosphor-icons/react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { errorCode, errorMessage } from '../api/client'
import { isDemoSession } from '../api/sample'
import { changePassword } from '../api/settings'
import { useAuth } from '../auth/context'
import { Alert, Badge, Button, Card, PageHeader, TextField, useToast } from '../components/ui'
import { initials } from '../lib/format'
import { applyServerErrors } from '../lib/forms'
import { HOME, ROLE_LABEL } from '../navigation'

interface PasswordForm {
  currentPassword: string
  newPassword: string
  confirmation: string
}

export default function AccountPage() {
  const { user } = useAuth()
  const toast = useToast()
  const [visible, setVisible] = useState(false)
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<PasswordForm>()
  if (!user) return null

  const save = handleSubmit(async ({ currentPassword, newPassword }) => {
    try {
      await changePassword(user.id, currentPassword, newPassword)
      reset()
      setVisible(false)
      toast.success('Password changed')
    } catch (error) {
      if (errorCode(error) === 'BAD_CREDENTIALS') {
        setError('currentPassword', { message: 'The current password is incorrect.' }, { shouldFocus: true })
      } else if (!applyServerErrors(error, setError)) {
        setError('root', { message: errorMessage(error) })
      }
    }
  })

  return (
    <div className="mx-auto max-w-3xl animate-rise">
      <Link to={HOME[user.role]} className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-brand-700 hover:underline">
        <ArrowLeft aria-hidden weight="bold" /> Back to home
      </Link>
      <PageHeader title="My account" />
      <Card className="mb-5 flex items-center gap-4">
        <span aria-hidden className="grid size-13 shrink-0 place-items-center rounded-full bg-brand-100 text-lg font-bold text-brand-800">
          {initials(user.fullName)}
        </span>
        <div className="min-w-0 wrap-anywhere">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-xl font-bold text-gray-950">{user.fullName}</h2>
            <Badge tone="info">{ROLE_LABEL[user.role]}</Badge>
          </div>
          {user.email && <p className="mt-1 text-[15px] text-gray-600">{user.email}</p>}
        </div>
      </Card>

      <Card>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-xl font-bold text-gray-950">
            <LockKey aria-hidden size={23} weight="duotone" className="text-brand-600" />
            Change password
          </h2>
          <button type="button" aria-pressed={visible} onClick={() => setVisible(!visible)} className="flex items-center gap-2 rounded-lg py-2 text-sm font-semibold text-brand-700 hover:underline">
            {visible ? <EyeSlash aria-hidden size={18} /> : <Eye aria-hidden size={18} />}
            {visible ? 'Hide passwords' : 'Show passwords'}
          </button>
        </div>
        {isDemoSession() && <Alert className="mb-5">Demo changes last until you reload this tab. Use a sample password.</Alert>}
        <form noValidate onSubmit={save} className="grid gap-5">
          {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}
          {user.email && <input type="hidden" name="username" value={user.email} autoComplete="username" />}
          <TextField label="Current password" type={visible ? 'text' : 'password'} autoComplete="current-password"
            error={errors.currentPassword?.message} {...register('currentPassword', { required: 'Enter your current password.' })} />
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="New password" type={visible ? 'text' : 'password'} autoComplete="new-password"
              hint="Use at least 8 characters." error={errors.newPassword?.message}
              {...register('newPassword', {
                required: 'Enter a new password.',
                minLength: { value: 8, message: 'Use at least 8 characters.' },
                validate: (value, fields) => {
                  if (value === fields.currentPassword) return 'Choose a different password.'
                  if (!value.trim()) return 'Enter a password containing more than spaces.'
                  return new TextEncoder().encode(value).length <= 72 || 'Use a shorter password (up to 72 bytes).'
                },
              })} />
            <TextField label="Confirm new password" type={visible ? 'text' : 'password'} autoComplete="new-password"
              error={errors.confirmation?.message} {...register('confirmation', {
                required: 'Type the new password again.',
                validate: (value, fields) => value === fields.newPassword || 'The two passwords do not match.',
              })} />
          </div>
          <div className="flex justify-end border-t border-gray-200 pt-5">
            <Button type="submit" className="max-sm:w-full" loading={isSubmitting}>Change password</Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
