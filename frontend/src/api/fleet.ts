import { api } from './client'
import { orSample } from './sample'
import * as sample from './sample-fleet'

export interface Vehicle {
  id: number
  label: string
  plate: string
  vehicleType: 'car' | 'scooter'
  status: 'available' | 'garage' | 'breakdown' | 'inactive'
  nextServiceDueOn: string | null
  nearestPaperExpiry: string | null
  insuranceExpiresOn: string | null
  isActive: boolean
  lessonsAfterInsurance: number
}

export interface VehicleInput {
  label: string
  plate: string
  vehicleType: Vehicle['vehicleType']
  nextServiceDueOn?: string | null
  insuranceExpiresOn?: string | null
  isActive?: boolean
}

interface Paper {
  id: number
  title: string
  expiresOn: string | null
  fileId: number | null
}

interface Service {
  id: number
  serviceDate: string
  description: string
  costPaise: number
}

interface Fuel {
  id: number
  fuelDate: string
  costPaise: number
  note: string
}

interface Block {
  id: number
  kind: 'breakdown' | 'garage'
  startsAt: string
  endsAt: string | null
  note: string
}

export interface FineInput {
  vehicleId: number
  offenceAt: string
  description: string
  amountPaise: number
}

interface Trace {
  lessonId: number | null
  drivingTestId: number | null
  instructorId: number | null
  learnerId: number | null
}

export interface Fine extends FineInput, Trace {
  id: number
  instructorName: string | null
  learnerName: string | null
  tracedBy: 'none' | 'staff' | 'system'
  traceBasis?: 'manual' | 'lesson' | 'between_lessons' | 'test' | null
}

interface NearbyLesson {
  lessonId: number
  instructorId: number
  learnerId: number
  instructorName: string
  learnerName: string
  startsAt: string
  endsAt: string
}

export interface VehicleDetail extends Vehicle {
  moved?: Recovery['moved']
  insuranceConflicts?: (Contact & { id: number })[]
  papers: (Paper & { filename: string | null })[]
  services: Service[]
  fuel: Fuel[]
  breakdowns: Block[]
  fines: Fine[]
  totals: { servicePaise: number; fuelPaise: number; totalPaise: number }
}

interface Contact {
  startsAt: string
  learnerName: string
  learnerPhone: string
}

type Booking = Contact & (
  | { lessonId: number; drivingTestId?: never }
  | { drivingTestId: number; lessonId?: never }
)

export interface Recovery {
  moved: (Booking & { from: string; to: string })[]
  needsReschedule: (Booking & { reason: string })[]
}

type Report = Recovery & { unavailability: Block & { vehicleId: number } }

export async function listVehicles(): Promise<Vehicle[]> {
  return orSample(
    async () => (await api.get<Vehicle[]>('/vehicles')).data,
    () => sample.demoFleet.map(({ id }) => sample.summary(id)),
  )
}

export async function getVehicle(id: number): Promise<VehicleDetail> {
  return orSample(
    async () => (await api.get<VehicleDetail>(`/vehicles/${id}`)).data,
    () => structuredClone(sample.demoVehicle(id)),
  )
}

export function addVehicle(input: VehicleInput): Promise<Vehicle> {
  return orSample(
    async () => (await api.post<Vehicle>('/vehicles', input)).data,
    () => sample.saveVehicle(input),
  )
}

export function editVehicle(id: number, input: VehicleInput): Promise<Vehicle> {
  return orSample(
    async () => (await api.patch<Vehicle>(`/vehicles/${id}`, input)).data,
    () => sample.saveVehicle(input, id),
  )
}

export function cancelGarage(blockId: number): Promise<void> {
  return orSample(
    async () => { await api.delete(`/vehicle-unavailability/${blockId}`) },
    () => sample.cancelGarage(blockId),
  )
}

export async function addPaper(id: number, input: { title: string; expiresOn?: string }): Promise<Paper> {
  return orSample(
    async () => (await api.post<Paper>(`/vehicles/${id}/papers`, input)).data,
    () => sample.addPaper(id, input),
  )
}

type PaperFile = { id: number; kind: 'vehicle_paper'; filename: string; sizeBytes: number }

export async function uploadPaper(paperId: number, file: File): Promise<PaperFile> {
  return orSample(
    async () => (await api.post<PaperFile>(`/vehicle-papers/${paperId}/file`, file, {
      headers: { 'Content-Type': file.type },
      params: { filename: file.name },
    })).data,
    () => sample.attachPaper(paperId, file),
  )
}

export async function addService(id: number, input: Omit<Service, 'id'> & { nextServiceDueOn?: string }): Promise<Service> {
  return orSample(
    async () => (await api.post<Service>(`/vehicles/${id}/services`, input)).data,
    () => sample.addService(id, input),
  )
}

export async function addFuel(id: number, input: { fuelDate: string; costPaise: number; note?: string }): Promise<Fuel> {
  return orSample(
    async () => (await api.post<Fuel>(`/vehicles/${id}/fuel`, input)).data,
    () => sample.addFuel(id, input),
  )
}

export async function reportBreakdown(id: number, input: { note?: string }): Promise<Report> {
  return orSample(
    async () => (await api.post<Report>(`/vehicles/${id}/breakdowns`, input)).data,
    () => sample.blockVehicle(id, input.note),
  )
}

export async function reportGarage(id: number, input: { startsAt: string; endsAt: string; note?: string }): Promise<Report> {
  return orSample(
    async () => (await api.post<Report>(`/vehicles/${id}/garage`, input)).data,
    () => sample.blockVehicle(id, input.note, input),
  )
}

export async function restoreVehicle(id: number): Promise<Block & { vehicleId: number }> {
  return orSample(
    async () => (await api.post<Block & { vehicleId: number }>(`/vehicles/${id}/restore`)).data,
    () => sample.restore(id),
  )
}

export type FineResult = {
  fine: Fine
  trace: Trace & { basis?: 'lesson' | 'between_lessons' | 'test'; before: NearbyLesson | null; after: NearbyLesson | null }
}

export async function recordFine(input: FineInput): Promise<FineResult> {
  return orSample(
    async () => (await api.post<FineResult>('/fines', input)).data,
    () => sample.traceFine(input),
  )
}

export async function assignFine(id: number, input: { instructorId?: number; learnerId?: number }): Promise<Fine> {
  return orSample(
    async () => (await api.patch<Fine>(`/fines/${id}`, input)).data,
    () => sample.assignFine(id, input),
  )
}

type Queued = Contact & { id: number; vehicleId: number | null }
type Queue = { lessons: Queued[]; tests: Queued[] }

export async function vehicleQueue(id: number): Promise<Recovery['needsReschedule']> {
  return orSample(() => fetchQueue(id), () => sample.queue(id))
}

async function fetchQueue(id: number): Promise<Recovery['needsReschedule']> {
  const { lessons, tests }: Queue = (await api.get<Queue>('/reschedule-queue')).data
  const contact = ({ startsAt, learnerName, learnerPhone }: Queued) => ({
    startsAt, learnerName, learnerPhone, reason: 'Choose a new time',
  })
  return [
    ...lessons.filter(row => row.vehicleId === id).map(row => ({ ...contact(row), lessonId: row.id })),
    ...tests.filter(row => row.vehicleId === id).map(row => ({ ...contact(row), drivingTestId: row.id })),
  ].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
}
