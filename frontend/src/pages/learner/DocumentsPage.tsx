import {
  CheckCircle, DownloadSimple, FileText, House, IdentificationCard, Image, UploadSimple, type Icon,
} from '@phosphor-icons/react'
import { useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { errorCode, errorMessage } from '../../api/client'
import {
  acceptedDocuments, downloadFile, fileIssue, getEnrolmentForm, listFiles, signEnrolment, uploadFile,
  type LearnerFile, type UploadKind,
} from '../../api/documents'
import { getLearner, type LearnerCourse } from '../../api/learners'
import { useAuth } from '../../auth/context'
import { SignaturePad } from '../../components/SignaturePad'
import { Alert, Badge, Button, Card, Empty, PageHeader, Skeleton, useToast } from '../../components/ui'
import { useLoad } from '../../hooks/useLoad'
import { formatPlainDate, formatTime, puneDate } from '../../lib/format'

const documents: { kind: UploadKind; label: string; icon: Icon }[] = [
  { kind: 'id_proof', label: 'ID proof', icon: IdentificationCard },
  { kind: 'address_proof', label: 'Address proof', icon: House },
  { kind: 'photo', label: 'Photo', icon: Image },
]

function FileLink({ file }: { file: LearnerFile }) {
  const [busy, setBusy] = useState(false)
  const toast = useToast()

  async function download() {
    setBusy(true)
    try {
      await downloadFile(file)
    } catch (cause) {
      toast.error(errorMessage(cause, 'Could not download this file. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <button
      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-1 text-left text-sm text-brand-700 hover:bg-brand-50 disabled:opacity-50"
      type="button"
      disabled={busy}
      onClick={download}
    >
      <DownloadSimple size={18} aria-hidden className="shrink-0" />
      <span className="min-w-0 flex-1 font-medium wrap-anywhere">
        <span className="sr-only">Download </span>
        {file.filename}
      </span>
      <span className="text-xs text-gray-600 tabular-nums">{Math.ceil(file.sizeBytes / 1024)} KB</span>
    </button>
  )
}

interface DocumentRowProps {
  learnerId: number
  type: (typeof documents)[number]
  files: LearnerFile[]
  onUpload: () => void
}

function DocumentRow({ learnerId, type, files, onUpload }: DocumentRowProps) {
  const { icon: IconFor, kind, label } = type
  const input = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const toast = useToast()
  const replace = files.length > 0 && kind !== 'photo'
  const action = replace ? 'Replace' : files.length ? 'Add another' : 'Choose file'

  async function save() {
    if (!pending || busy) return
    setBusy(true)
    setError('')
    try {
      const issue = await fileIssue(pending)
      if (issue) {
        setError(issue)
        setPending(null)
        return
      }
      await uploadFile(learnerId, kind, pending)
      toast.success(`${label} uploaded`)
      setPending(null)
      onUpload()
    } catch (cause) {
      setError(errorMessage(cause, 'Could not upload this file. Try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="py-3 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-semibold">
          <IconFor size={22} weight="duotone" className="text-brand-600" aria-hidden />{label}
        </h3>
        <input
          ref={input}
          hidden
          aria-label={label}
          type="file"
          accept={acceptedDocuments}
          onChange={event => {
            setPending(event.currentTarget.files?.[0] ?? null)
            setError('')
            event.currentTarget.value = ''
          }}
        />
        {!pending && (
          <Button variant="secondary" size="sm" className="min-h-11" onClick={() => input.current?.click()} aria-label={`${action} for ${label}`}>
            {action}
          </Button>
        )}
      </div>
      {files.map(file => <FileLink key={file.id} file={file} />)}
      {pending && (
        <div className="mt-2 rounded-xl bg-gray-50 p-3">
          <p className="text-sm font-medium wrap-anywhere">{pending.name}</p>
          {replace && <p className="mt-1 text-sm text-gray-600">Uploading will replace the current file.</p>}
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button variant="ghost" disabled={busy} onClick={() => { setError(''); setPending(null) }}>Cancel</Button>
            <Button loading={busy} onClick={save}>
              {!busy && <UploadSimple size={18} aria-hidden />}
              {busy ? 'Uploading…' : 'Upload'}
            </Button>
          </div>
        </div>
      )}
      {error && <Alert tone="danger" className="mt-2">{error}</Alert>}
    </li>
  )
}

/** The office and the learner use the same protected file endpoints. */
export function LearnerDocuments({ learnerId, revision = 0 }: { learnerId: number; revision?: number }) {
  const files = useLoad(() => listFiles(learnerId), [learnerId, revision])
  const entries = files.data ?? []
  const count = documents.filter(({ kind }) => entries.some(row => row.kind === kind)).length
  const signatures = entries.filter(row => row.kind === 'signature')

  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Documents</h2>
        {files.data && <Badge tone={count === documents.length ? 'success' : 'info'}>{count} of {documents.length} uploaded</Badge>}
      </div>
      <p className="mt-1 text-sm text-gray-600">JPEG, PNG or PDF up to 2 MB each.</p>
      {files.error && (
        <Alert className="mt-4" tone="danger">
          <p>{files.error}</p>
          <Button className="mt-2" variant="secondary" size="sm" onClick={files.reload}>Try again</Button>
        </Alert>
      )}
      {files.loading && !files.data && <Skeleton className="mt-4 h-40 rounded-xl" />}
      {files.data && (
        <ul className="mt-4 divide-y divide-gray-200 border-t border-gray-200">
          {documents.map(type => (
            <DocumentRow key={type.kind} learnerId={learnerId} type={type} files={entries.filter(row => row.kind === type.kind)} onUpload={files.reload} />
          ))}
          {signatures.length > 0 && (
            <li className="pt-4">
              <h3 className="text-base font-semibold">Saved signatures</h3>
              {signatures.map(file => <FileLink key={file.id} file={file} />)}
            </li>
          )}
        </ul>
      )}
    </Card>
  )
}

function CourseForm({ course, onSigned }: { course: LearnerCourse; onSigned: () => void }) {
  const form = useLoad(() => getEnrolmentForm(course.enrolmentId), [course.enrolmentId])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [signed, setSigned] = useState<string | null>(null)
  const signedAt = signed ?? form.data?.signedAt
  const toast = useToast()

  async function confirm(png: string) {
    if (saving || signedAt) return
    setSaving(true)
    setError('')
    try {
      const result = await signEnrolment(course.enrolmentId, png)
      setSigned(result.signedAt)
      onSigned()
      toast.success('Enrolment form signed')
    } catch (cause) {
      if (errorCode(cause) === 'ALREADY_SIGNED') {
        form.reload()
        onSigned()
      } else {
        setError(errorMessage(cause))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">Enrolment form</h2>
        {form.data && <Badge tone={signedAt ? 'success' : 'warning'}>{signedAt ? 'Signed' : 'To sign'}</Badge>}
      </div>
      {form.loading ? <Skeleton className="mt-4 h-32 rounded-xl" /> : form.error ? (
        <Alert tone="danger" className="mt-4">
          <p>{form.error}</p>
          <Button className="mt-2" size="sm" variant="secondary" onClick={form.reload}>Try again</Button>
        </Alert>
      ) : form.data && (
        <>
          <p className="mt-1 text-sm font-medium text-brand-700">{course.name} · {formatPlainDate(puneDate(form.data.enrolledAt))}</p>
          <p className="mt-4 leading-relaxed wrap-anywhere whitespace-pre-line text-gray-800">{form.data.formText}</p>
          {signedAt ? (
            <p className="mt-4 flex items-center gap-2 text-sm font-semibold text-emerald-800">
              <CheckCircle weight="fill" size={20} aria-hidden />
              <time dateTime={signedAt}>Signed {formatPlainDate(puneDate(signedAt))} at {formatTime(signedAt)} IST</time>
            </p>
          ) : <SignaturePad saving={saving} onConfirm={confirm} />}
          {error && <Alert className="mt-3" tone="danger">{error}</Alert>}
        </>
      )}
    </Card>
  )
}

export default function DocumentsPage() {
  const { user } = useAuth()
  const learnerId = user?.learnerId
  const [params] = useSearchParams()
  const selected = Number(params.get('enrolmentId'))
  const learner = useLoad(() => learnerId ? getLearner(learnerId) : Promise.resolve(null), [learnerId])
  const [revision, setRevision] = useState(0)

  if (!learnerId) return <Alert tone="danger">This account has no learner profile. Contact the school office.</Alert>

  const courses = learner.data?.courses ?? []
  const selectedCourse = courses.find(course => course.enrolmentId === selected)
  const formFor = (course: LearnerCourse) => (
    <CourseForm key={course.enrolmentId} course={course} onSigned={() => setRevision(value => value + 1)} />
  )

  return (
    <>
      <PageHeader title="Documents and form" />
      <div className="flex flex-col gap-5">
        {selectedCourse && formFor(selectedCourse)}
        <LearnerDocuments learnerId={learnerId} revision={revision} />
        {learner.loading && <Skeleton className="h-60 rounded-2xl" />}
        {learner.error && (
          <Alert tone="danger" title="Could not load enrolment forms">
            <p>{learner.error}</p>
            <Button variant="secondary" size="sm" className="mt-2" onClick={learner.reload}>Try again</Button>
          </Alert>
        )}
        {learner.data && !courses.length && <Empty icon={FileText} title="No enrolment forms">Your form will appear when the office enrols you in a course.</Empty>}
        {courses.filter(course => course !== selectedCourse).map(formFor)}
      </div>
    </>
  )
}
