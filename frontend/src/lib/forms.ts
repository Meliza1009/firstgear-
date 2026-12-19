import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { apiError } from '../api/client'
import type { FieldIssue } from '../types'

/**
 * Puts each of the server's validation messages on its field.
 * `fieldFor` maps a server path such as 'learner.phone' to the form's own field name.
 * Returns false when the error was not a field error, so the caller shows it at the top of the form.
 */
export function applyServerErrors<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>, fieldFor: (path: string) => string = (path) => path): boolean {
  const body = apiError(error)
  if (!body || !['VALIDATION', 'VALIDATION_ERROR'].includes(body.code) || !Array.isArray(body.details)) return false
  let applied = false
  for (const issue of body.details as Partial<FieldIssue>[]) {
    if (!issue.path || !issue.message) continue
    setError(fieldFor(issue.path) as Path<T>, { type: 'server', message: issue.message })
    applied = true
  }
  return applied
}
