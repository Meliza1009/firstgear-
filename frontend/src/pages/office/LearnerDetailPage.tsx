import {
  ArrowLeft, CarProfile, ChartLineUp, ClockCounterClockwise, Files, IdentificationCard, Key,
  Moped, PencilSimple, Plus, Receipt, SteeringWheel,
} from '@phosphor-icons/react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useParams } from 'react-router-dom'
import { errorCode, errorMessage } from '../../api/client'
import { getLicence } from '../../api/licensing'
import {
  editLearner, getLearner, issueTemporaryPassword, learnerHistory, type ContactChanges, type LearnerProfile,
} from '../../api/learners'
import { Alert, Badge, Button, Card, Empty, Modal, PageHeader, PageSpinner, SelectField, Sheet, TextField, useToast } from '../../components/ui'
import { Invoices } from '../../components/Invoices'
import { ProgressCard } from '../../components/ProgressCard'
import { useLoad } from '../../hooks/useLoad'
import { applyServerErrors } from '../../lib/forms'
import { formatPaise, formatPhone, formatPlainDate, formatTime, puneDate } from '../../lib/format'
import type { LearnerSummary } from '../../types'
import { LearnerDocuments } from '../learner/DocumentsPage'
import { FurtherCourse } from './EnrolPage'

const sections = [
  { name: 'Courses', icon: SteeringWheel },
  { name: 'History', icon: ClockCounterClockwise },
  { name: 'Documents', icon: Files },
  { name: 'Progress', icon: ChartLineUp },
  { name: 'Licence', icon: IdentificationCard },
  { name: 'Bills', icon: Receipt },
]

function LoadError({ error, reload }: { error: string; reload: () => void }) {
  return (
    <Alert tone="danger">
      <p>{error}</p>
      <Button size="sm" variant="secondary" onClick={reload} className="mt-3">Try again</Button>
    </Alert>
  )
}

type ContactForm = Pick<LearnerSummary, 'fullName' | 'phone' | 'email' | 'address'> & { dateOfBirth: string }

function EditContact({ learner, onClose, onSaved }: { learner: LearnerProfile; onClose: () => void; onSaved: () => void }) {
  const { fullName, phone, email, address, dateOfBirth } = learner
  const { register, handleSubmit, setError, formState: { errors, isSubmitting, isDirty } } = useForm<ContactForm>({
    defaultValues: { fullName, phone, email, address, dateOfBirth: dateOfBirth ?? '' },
  })
  const toast = useToast()

  async function save(values: ContactForm) {
    const changes: ContactChanges = {}
    if (values.fullName.trim() !== fullName) changes.fullName = values.fullName.trim()
    if (values.phone.trim() !== phone) changes.phone = values.phone.trim()
    if (values.address.trim() !== address) changes.address = values.address.trim()
    if (values.email.trim().toLowerCase() !== email) changes.email = values.email.trim().toLowerCase()
    if (values.dateOfBirth && values.dateOfBirth !== dateOfBirth) changes.dateOfBirth = values.dateOfBirth
    if (!Object.keys(changes).length) return onClose()
    try {
      await editLearner(learner.id, changes)
      toast.success('Learner details saved')
      onSaved()
    } catch (error) {
      if (applyServerErrors(error, setError)) return
      setError(errorCode(error) === 'EMAIL_IN_USE' ? 'email' : 'root', { message: errorMessage(error) })
    }
  }

  return (
    <Sheet
      open
      busy={isSubmitting}
      title="Edit learner"
      onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancel</Button>
        <Button form="edit-learner" type="submit" loading={isSubmitting} disabled={!isDirty}>Save changes</Button>
      </>}
    >
      <form id="edit-learner" noValidate onSubmit={handleSubmit(save)} className="space-y-5">
        {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}
        <TextField label="Full name" autoComplete="off" error={errors.fullName?.message}
          {...register('fullName', { validate: value => !!value.trim() || 'Enter the learner’s full name' })} />
        <TextField label="Phone" type="tel" autoComplete="off" error={errors.phone?.message}
          {...register('phone', {
            required: 'Enter a phone number',
            validate: value => value === phone || /^\+?[0-9]{10,15}$/.test(value.replaceAll(' ', '')) || 'Enter a phone number with 10 to 15 digits',
          })} />
        <TextField label="Email" type="email" autoComplete="off" error={errors.email?.message}
          hint={learner.courses.length ? 'Changing this address also changes the learner’s sign-in email.' : undefined}
          {...register('email', { required: email ? 'Enter an email address' : false, pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email address' } })} />
        <TextField label="Date of birth" type="date" max={puneDate()} error={errors.dateOfBirth?.message}
          {...register('dateOfBirth', {
            required: dateOfBirth ? 'Enter a date of birth' : false,
            validate: value => !value || value <= puneDate() || 'The date of birth cannot be in the future',
          })} />
        <TextField label="Address" autoComplete="off" error={errors.address?.message} {...register('address')} />
      </form>
    </Sheet>
  )
}

function PasswordDialog({ learner, onClose }: { learner: LearnerProfile; onClose: () => void }) {
  const accounts = [
    ...(learner.userId ? [{ id: learner.userId, name: learner.fullName, email: learner.email, role: 'Learner' }] : []),
    ...(learner.parents ?? []).map(parent => ({ id: parent.userId, name: parent.fullName, email: parent.email, role: 'Parent' })),
  ]
  const [accountId, setAccountId] = useState(accounts[0]?.id)
  const selected = accounts.find(account => account.id === accountId)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function issue() {
    if (saving || !selected) return
    setSaving(true)
    setError('')
    try {
      const result = await issueTemporaryPassword(selected.id)
      setPassword(result.temporaryPassword)
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      busy={saving}
      title="Temporary password"
      onClose={onClose}
      footer={password ? <Button onClick={onClose}>Done</Button> : <>
        <Button onClick={onClose} variant="secondary" disabled={saving}>Cancel</Button>
        <Button onClick={issue} loading={saving} disabled={!selected}>Issue password</Button>
      </>}
    >
      {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
      {accounts.length > 1 && !password && (
        <SelectField
          label="Sign-in account"
          className="mb-4"
          disabled={saving}
          value={accountId}
          onChange={event => {
            setAccountId(Number(event.target.value))
            setError('')
          }}
        >
          {accounts.map(account => <option key={account.id} value={account.id}>{account.role} · {account.name}</option>)}
        </SelectField>
      )}
      <p className="font-semibold wrap-anywhere">{selected?.name} · {selected?.email}</p>
      {password ? (
        <div className="mt-4 space-y-4">
          <Alert tone="success">Share this password only with the account holder. It appears once.</Alert>
          <p className="rounded-xl bg-gray-100 px-4 py-3 font-mono break-all select-all">{password}</p>
        </div>
      ) : <p className="mt-2 text-gray-600">This will replace the current password immediately. Confirm the account holder’s identity before continuing.</p>}
    </Modal>
  )
}

function Courses({ learner }: { learner: LearnerProfile }) {
  if (!learner.courses.length) return <Empty title="No courses yet" icon={SteeringWheel}>Use Add course to enrol this learner.</Empty>
  return (
    <div className="grid gap-4 md:grid-cols-2 [&>section:only-child]:col-span-full">
      {learner.courses.map(({ enrolmentId, name, vehicleType, counts, status }) => {
        const Icon = vehicleType === 'car' ? CarProfile : Moped
        return (
          <Card key={enrolmentId}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2.5 text-lg font-semibold text-gray-950">
                <Icon className="size-6 shrink-0 text-brand-600" weight="duotone" aria-hidden />
                {name}
              </h2>
              <Badge tone={status === 'active' ? 'success' : 'neutral'}>{status === 'active' ? 'Active' : 'Completed'}</Badge>
            </div>
            <p className="mt-5 flex items-baseline gap-2 text-gray-700">
              <strong className="text-3xl font-bold text-gray-950 tabular-nums">{counts.left}</strong>
              {counts.left === 1 ? 'lesson left' : 'lessons left'}
            </p>
            <progress aria-label="Lessons used" value={counts.counted} max={counts.entitled || 1}
              className="mt-3 block h-2 w-full overflow-hidden rounded-lg bg-gray-100 accent-brand-600 [&::-webkit-progress-bar]:bg-gray-100 [&::-webkit-progress-value]:bg-brand-600" />
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-sm text-gray-600">
              <span>{counts.counted} of {counts.entitled} used</span>
              {status === 'active' && <span>{counts.bookable} still bookable</span>}
            </div>
          </Card>
        )
      })}
    </div>
  )
}

function History({ id }: { id: number }) {
  const { data, error, loading, reload } = useLoad(() => learnerHistory(id), [id])
  if (loading) return <PageSpinner label="Loading history" />
  if (error) return <LoadError error={error} reload={reload} />
  if (!data?.length) return <Empty icon={ClockCounterClockwise} title="No activity recorded" />
  return (
    <Card>
      <h2 className="mb-4 text-lg font-semibold text-gray-950">Learner history</h2>
      <ol className="divide-y divide-gray-100">
        {data.map((event, index) => (
          <li className="grid gap-1.5 py-4 text-[15px] sm:grid-cols-[12rem_1fr]" key={`${event.at}-${index}`}>
            <time className="text-sm text-gray-600 tabular-nums" dateTime={event.at}>{formatPlainDate(puneDate(event.at))} · {formatTime(event.at)}</time>
            <div>
              <p className="font-semibold capitalize">{event.type.replaceAll('_', ' ')}</p>
              <p className="text-gray-700">{event.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  )
}

function Licence({ id }: { id: number }) {
  const { data, error, loading, reload } = useLoad(() => getLicence(id), [id])
  if (loading) return <PageSpinner label="Loading licence" />
  if (error) return <LoadError error={error} reload={reload} />
  if (!data) return <Empty title="No learner’s licence required" icon={IdentificationCard}>No course on this record requires licence tracking.</Empty>
  const fields = [
    ['Licence number', data.licenceNumber],
    ['Learner’s test', data.llTestOn && formatPlainDate(data.llTestOn)],
    ['Issued', data.issuedOn && formatPlainDate(data.issuedOn)],
    ['Expires', data.expiresOn && formatPlainDate(data.expiresOn)],
    ['Earliest driving test', data.earliestTestOn && formatPlainDate(data.earliestTestOn)],
    ['Driving test', data.test && `${formatPlainDate(puneDate(data.test.startsAt))} · ${formatTime(data.test.startsAt)} · ${data.test.needsReschedule ? 'Needs a new time' : data.test.outcome}`],
  ]
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">{data.stage}</h2>
        <Link to={`/office/licences?learnerId=${id}`} className="font-semibold text-brand-700 hover:underline">Open licence tracker</Link>
      </div>
      <dl className="mt-5 grid gap-4 sm:grid-cols-2">
        {fields.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-gray-600">{label}</dt>
            <dd className="font-medium">{value ?? 'Not recorded'}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function LearnerRecord({ id }: { id: number }) {
  const { data: person, error, loading, reload } = useLoad(() => getLearner(id), [id])
  const [section, setSection] = useState('Courses')
  const [dialog, setDialog] = useState<'edit' | 'password' | 'course' | null>(null)
  const close = () => setDialog(null)
  const refresh = () => {
    close()
    reload()
  }
  if (loading) return <PageSpinner label="Loading learner" />
  if (error || !person) return <LoadError error={error ?? 'Learner not found.'} reload={reload} />

  return (
    <div className="wrap-anywhere">
      <PageHeader
        title={person.fullName}
        description={person.learnerCode}
        actions={<>
          <Button variant="secondary" onClick={() => setDialog('edit')}><PencilSimple size={18} aria-hidden /> Edit details</Button>
          <Button onClick={() => setDialog('course')}><Plus weight="bold" size={18} aria-hidden /> Add course</Button>
        </>}
      />
      <Card>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-4 xl:grid-cols-[1fr_1.5fr_1fr_1.5fr]">
          <div>
            <dt className="text-sm text-gray-600">Phone</dt>
            <dd><a href={`tel:${person.phone}`} className="font-semibold text-brand-700 hover:underline">{formatPhone(person.phone)}</a></dd>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-sm text-gray-600">Email</dt>
            <dd className="font-medium">{person.email || 'Not recorded'}</dd>
          </div>
          <div className="max-sm:col-start-2 max-sm:row-start-1">
            <dt className="text-sm text-gray-600">Date of birth</dt>
            <dd className="font-medium">{person.dateOfBirth ? formatPlainDate(person.dateOfBirth) : 'Not recorded'}</dd>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-sm text-gray-600">Address</dt>
            <dd className="font-medium">{person.address || 'Not recorded'}</dd>
          </div>
        </dl>
        {person.parents?.map(parent => (
          <div key={parent.userId} className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="text-gray-600">Parent</span>
            <span className="font-semibold">{parent.fullName}</span>
            <span className="text-gray-700">{parent.email}</span>
            <Badge tone="info">{parent.paysForCourse ? 'Progress and bills' : 'Progress only'}</Badge>
          </div>
        ))}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-t border-gray-200 pt-4">
          <button type="button" onClick={() => setSection('Bills')} className="flex items-center gap-2 rounded-lg text-[15px] text-gray-600 hover:underline">
            Outstanding balance <span className="text-lg font-bold text-brand-700 tabular-nums">{formatPaise(person.balancePaise)}</span>
          </button>
          {person.userId || person.parents?.length ? (
            <Button variant="secondary" size="sm" onClick={() => setDialog('password')}>
              <Key size={18} aria-hidden /> New temporary password
            </Button>
          ) : null}
        </div>
      </Card>

      <div role="group" aria-label="Learner record" className="my-5 grid grid-cols-3 gap-1 rounded-xl bg-gray-200/70 p-1 sm:grid-cols-6">
        {sections.map(({ name, icon: Icon }) => (
          <button
            type="button" key={name} aria-pressed={section === name} onClick={() => setSection(name)}
            className="flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg text-sm font-semibold text-gray-600 transition-colors hover:text-brand-700 aria-pressed:bg-white aria-pressed:text-brand-700 aria-pressed:shadow-xs sm:min-h-14 xl:min-h-11 xl:flex-row xl:gap-2 xl:text-[15px]"
          >
            <Icon weight={section === name ? 'duotone' : 'regular'} className="size-5 shrink-0" aria-hidden />
            {name}
          </button>
        ))}
      </div>
      {section === 'Documents' && <LearnerDocuments learnerId={id} />}
      {section === 'Progress' && <ProgressCard learnerId={id} />}
      {section === 'Bills' && <Invoices learnerId={id} />}
      {section === 'Courses' && <Courses learner={person} />}
      {section === 'History' && <History id={id} />}
      {section === 'Licence' && <Licence id={id} />}
      {dialog === 'edit' && <EditContact learner={person} onClose={close} onSaved={refresh} />}
      {dialog === 'password' && <PasswordDialog learner={person} onClose={close} />}
      {dialog === 'course' && <FurtherCourse learner={person} onClose={refresh} />}
    </div>
  )
}

export default function LearnerDetailPage() {
  const { id } = useParams()
  const { state } = useLocation()
  return (
    <>
      <Link to="/office/learners" state={state} className="mb-3 inline-flex items-center gap-1.5 rounded text-sm font-semibold text-brand-700 hover:underline">
        <ArrowLeft aria-hidden /> Back to learners
      </Link>
      {id && /^[1-9]\d*$/.test(id) && Number.isSafeInteger(Number(id))
        ? <LearnerRecord key={id} id={Number(id)} />
        : <Alert tone="danger">Invalid learner number.</Alert>}
    </>
  )
}
