import { AxiosError } from 'axios'
import { SAMPLE_TOKEN_PREFIX, TOKEN_KEY } from './client'

/**
 * Sample data stands in for routes the backend lanes have not merged yet.
 * It is used only when VITE_SAMPLE_DATA=true and the real call fails because the route is not there.
 */
export const sampleEnabled = import.meta.env.VITE_SAMPLE_DATA === 'true'

let used = false
const listeners = new Set<() => void>()

export const sampleWasUsed = () => used
export function subscribeSample(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function routeNotBuilt(error: unknown): boolean {
  if (!(error instanceof AxiosError)) return false
  if (!error.response) return true
  const status = error.response.status
  if (status === 404 || status === 501) return true
  return status === 401 && (localStorage.getItem(TOKEN_KEY) ?? '').startsWith(SAMPLE_TOKEN_PREFIX)
}

export async function orSample<T>(real: () => Promise<T>, sample: () => T | Promise<T>): Promise<T> {
  if (!sampleEnabled) return real()
  try {
    return await real()
  } catch (error) {
    if (!routeNotBuilt(error)) throw error
    if (!used) {
      used = true
      listeners.forEach((listener) => listener())
    }
    return sample()
  }
}

/** A short pause so loading states are visible while working on sample data. */
export const samplePause = (ms = 250) => new Promise<void>((resolve) => setTimeout(resolve, ms))
