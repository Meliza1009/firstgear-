import { SAMPLE_TOKEN_PREFIX, TOKEN_KEY } from './client'

export const sampleEnabled = import.meta.env.VITE_SAMPLE_DATA === 'true'

export function isDemoSession() {
  return sampleEnabled && !!localStorage.getItem(TOKEN_KEY)?.startsWith(SAMPLE_TOKEN_PREFIX)
}

/** Keep demo state isolated. A failed real write must never look like a successful demo write. */
export async function orSample<T>(real: () => Promise<T>, sample: () => T | Promise<T>): Promise<T> {
  return isDemoSession() ? sample() : real()
}

export const samplePause = (ms = 250) => new Promise<void>((resolve) => setTimeout(resolve, ms))
