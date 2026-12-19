import { useCallback, useEffect, useRef, useState } from 'react'
import { errorMessage } from '../api/client'

interface Loaded<T> {
  data: T | null
  error: string | null
  loading: boolean
  reload: () => void
}

/** Runs a request when the screen opens and whenever `deps` change. Ignores answers that arrive out of order. */
export function useLoad<T>(load: () => Promise<T>, deps: unknown[]): Loaded<T> {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const latest = useRef(0)

  useEffect(() => {
    const run = ++latest.current
    setLoading(true)
    setError(null)
    load()
      .then((result) => {
        if (run === latest.current) setData(result)
      })
      .catch((cause) => {
        if (run === latest.current) setError(errorMessage(cause))
      })
      .finally(() => {
        if (run === latest.current) setLoading(false)
      })
    return () => { latest.current++ }
  }, [...deps, tick])

  const reload = useCallback(() => setTick((n) => n + 1), [])
  return { data, error, loading, reload }
}
