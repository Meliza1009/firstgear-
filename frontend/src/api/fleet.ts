import { api } from './client'

export interface Vehicle {
  id: number
  label: string
  plate: string
  vehicleType: 'car' | 'scooter'
  status: 'available' | 'garage' | 'breakdown' | 'inactive'
  nextServiceDueOn: string | null
  nearestPaperExpiry: string | null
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

interface FineInput {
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
  return (await api.get<Vehicle[]>('/vehicles')).data
}

export async function getVehicle(id: number): Promise<VehicleDetail> {
  return (await api.get<VehicleDetail>(`/vehicles/${id}`)).data
}

export async function addPaper(id: number, input: { title: string; expiresOn?: string }): Promise<Paper> {
  return (await api.post<Paper>(`/vehicles/${id}/papers`, input)).data
}

type PaperFile = { id: number; kind: 'vehicle_paper'; filename: string; sizeBytes: number }

export async function uploadPaper(paperId: number, file: File): Promise<PaperFile> {
  return (await api.post<PaperFile>(`/vehicle-papers/${paperId}/file`, file, {
    headers: { 'Content-Type': file.type },
    params: { filename: file.name },
  })).data
}

export async function addService(id: number, input: Omit<Service, 'id'> & { nextServiceDueOn?: string }): Promise<Service> {
  return (await api.post<Service>(`/vehicles/${id}/services`, input)).data
}

export async function addFuel(id: number, input: { fuelDate: string; costPaise: number; note?: string }): Promise<Fuel> {
  return (await api.post<Fuel>(`/vehicles/${id}/fuel`, input)).data
}

export async function reportBreakdown(id: number, input: { note?: string }): Promise<Report> {
  return (await api.post<Report>(`/vehicles/${id}/breakdowns`, input)).data
}

export async function reportGarage(id: number, input: { startsAt: string; endsAt: string; note?: string }): Promise<Report> {
  return (await api.post<Report>(`/vehicles/${id}/garage`, input)).data
}

export async function restoreVehicle(id: number): Promise<Block & { vehicleId: number }> {
  return (await api.post<Block & { vehicleId: number }>(`/vehicles/${id}/restore`)).data
}

type FineResult = {
  fine: Fine
  trace: Trace & { before: NearbyLesson | null; after: NearbyLesson | null }
}

export async function recordFine(input: FineInput): Promise<FineResult> {
  return (await api.post<FineResult>('/fines', input)).data
}

export async function assignFine(id: number, input: { instructorId?: number; learnerId?: number }): Promise<Fine> {
  return (await api.patch<Fine>(`/fines/${id}`, input)).data
}

type Queued = Contact & { id: number; vehicleId: number | null }
type Queue = { lessons: Queued[]; tests: Queued[] }

export async function vehicleQueue(id: number): Promise<Recovery['needsReschedule']> {
  const { lessons, tests }: Queue = (await api.get<Queue>('/reschedule-queue')).data
  const contact = ({ startsAt, learnerName, learnerPhone }: Queued) => ({
    startsAt, learnerName, learnerPhone, reason: 'Choose a new time',
  })
  return [
    ...lessons.filter(row => row.vehicleId === id).map(row => ({ ...contact(row), lessonId: row.id })),
    ...tests.filter(row => row.vehicleId === id).map(row => ({ ...contact(row), drivingTestId: row.id })),
  ].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
}
