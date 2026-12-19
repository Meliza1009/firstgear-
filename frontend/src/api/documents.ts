import { schoolNow } from '../lib/format'
import { api, SampleError } from './client'
import { orSample } from './sample'
import { courses, demoEnrolments, learners, newId } from './sample-data'

export type UploadKind = 'id_proof' | 'address_proof' | 'photo'

export interface LearnerFile {
  id: number
  kind: UploadKind | 'signature'
  filename: string
  sizeBytes: number
}

export interface EnrolmentForm {
  id: number
  learnerId: number
  enrolledAt: string
  signedAt: string | null
  formText: string
  wantsPickup: boolean
  pickupAddress: string
  wantsWomanInstructor: boolean
}

const headers = new Map([
  ['image/jpeg', [0xff, 0xd8, 0xff]],
  ['image/png', [0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]],
  ['application/pdf', [37, 80, 68, 70, 45]],
])

export const acceptedDocuments = Array.from(headers.keys()).join(',')

export async function fileIssue(file: File) {
  if (!file.size) return 'This file is empty. Choose another file.'
  if (file.size > 2 * 1024 * 1024) return 'Choose a file up to 2 MB.'
  if (!file.name.trim() || file.name.length > 255 || /[/\\]/.test(file.name)) return 'Use a file name of up to 255 characters without a path.'
  const expected = headers.get(file.type)
  if (!expected) return 'Choose a JPEG, PNG or PDF.'
  const start = new Uint8Array(await file.slice(0, expected.length).arrayBuffer())
  if (!expected.every((byte, index) => start[index] === byte)) return 'The contents don’t match the file type. Choose a valid JPEG, PNG or PDF.'
  return null
}

// Keep demo uploads in this tab only. Proofs replace earlier copies, photos and signatures accumulate.
const demoFiles: { learnerId: number; info: LearnerFile; blob: Blob }[] = []

export function demoDocumentKinds(learnerId: number) {
  return [...new Set(demoFiles.flatMap(({ learnerId: id, info }) =>
    id === learnerId && info.kind !== 'signature' ? [info.kind] : [],
  ))]
}

function saveDemoFile(learnerId: number, kind: LearnerFile['kind'], filename: string, blob: Blob) {
  const old = kind === 'id_proof' || kind === 'address_proof'
    ? demoFiles.findIndex(row => row.learnerId === learnerId && row.info.kind === kind) : -1
  const info = { id: old >= 0 ? demoFiles[old].info.id : newId(), kind, filename, sizeBytes: blob.size }
  if (old !== -1) demoFiles.splice(old, 1)
  demoFiles.unshift({ learnerId, info, blob })
  return info
}

export function listFiles(learnerId: number): Promise<LearnerFile[]> {
  return orSample(
    async () => (await api.get<LearnerFile[]>(`/learners/${learnerId}/files`)).data,
    () => demoFiles.filter(row => row.learnerId === learnerId).map(row => row.info),
  )
}

export function uploadFile(learnerId: number, kind: UploadKind, file: File): Promise<LearnerFile> {
  return orSample(
    async () => (await api.post<LearnerFile>(`/learners/${learnerId}/files`, file, {
      params: { kind, filename: file.name },
      headers: { 'Content-Type': file.type },
    })).data,
    () => saveDemoFile(learnerId, kind, file.name, file),
  )
}

export async function downloadFile(file: LearnerFile) {
  const blob = await orSample(
    async () => (await api.get<Blob>(`/files/${file.id}`, { responseType: 'blob' })).data,
    () => {
      const row = demoFiles.find(entry => entry.info.id === file.id)
      if (!row) throw new SampleError('NOT_FOUND', 'Could not find this document.')
      return row.blob
    },
  )
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = file.filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
}

function demoForm(id: number) {
  const enrolment = demoEnrolments.find(row => row.id === id)
  if (!enrolment) throw new SampleError('NOT_FOUND', 'Could not find this enrolment.')
  return enrolment
}

export function getEnrolmentForm(id: number): Promise<EnrolmentForm> {
  return orSample(
    async () => (await api.get<EnrolmentForm>(`/enrolments/${id}`)).data,
    () => {
      const row = demoForm(id)
      const learner = learners.find(person => person.id === row.learnerId)!
      const course = courses.find(item => item.id === row.courseId)!
      const formText = `I, ${learner.fullName} (${learner.learnerCode}), enrol in ${course.name} at FirstGear for ${row.lessonsPurchased} ${row.vehicleType} lessons of ${course.lessonMinutes} minutes each.`
      return { ...row, formText, enrolledAt: row.createdAt }
    },
  )
}

export function signEnrolment(id: number, signaturePng: string): Promise<{ signedAt: string }> {
  return orSample(
    async () => (await api.post<{ signedAt: string }>(`/enrolments/${id}/sign`, { signaturePng })).data,
    () => {
      const row = demoForm(id)
      if (row.signedAt) throw new SampleError('ALREADY_SIGNED', 'This form has already been signed.')
      const png = Uint8Array.from(atob(signaturePng), char => char.charCodeAt(0))
      saveDemoFile(row.learnerId, 'signature', 'signature.png', new Blob([png], { type: 'image/png' }))
      row.signedAt = schoolNow().toISOString()
      return { signedAt: row.signedAt }
    },
  )
}
