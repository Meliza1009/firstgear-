export type Role = 'owner' | 'office' | 'instructor' | 'learner' | 'parent'

export interface User {
  id: number
  email: string
  fullName: string
  role: Role
  learnerId: number | null
  instructorId: number | null
}

export interface ApiErrorBody {
  error: string
  code: string
  details?: unknown
}

export interface FieldIssue {
  path: string
  message: string
}
