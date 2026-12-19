import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { apiError } from '../api/client'
import type { FieldIssue } from '../types'

/**
 * Puts each of the server's validation messages on its field.
 * Returns false when the error was not a field error, so the caller shows it at the top of the form.
 */
export function applyServerErrors<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>): boolean {
  const body = apiError(error)
  if (body?.code !== 'VALIDATION' || !Array.isArray(body.details)) return false
  let applied = false
  for (const issue of body.details as Partial<FieldIssue>[]) {
    if (!issue.path || !issue.message) continue
    setError(issue.path as Path<T>, { type: 'server', message: issue.message })
    applied = true
  }
  return applied
}
