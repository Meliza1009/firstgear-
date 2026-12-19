import axios, { AxiosError } from 'axios'
import type { ApiErrorBody } from '../types'

export const TOKEN_KEY = 'firstgear_token'
export const SIGNED_OUT_EVENT = 'firstgear:signed-out'
export const SAMPLE_TOKEN_PREFIX = 'sample:'

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api',
  timeout: 15000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const token = localStorage.getItem(TOKEN_KEY)
    const isLogin = error.config?.url?.endsWith('/auth/login')
    if (error.response?.status === 401 && token && !token.startsWith(SAMPLE_TOKEN_PREFIX) && !isLogin) {
      localStorage.removeItem(TOKEN_KEY)
      window.dispatchEvent(new Event(SIGNED_OUT_EVENT))
    }
    return Promise.reject(error)
  },
)

/** An error raised by sample data, shaped like the API's own errors. */
export class SampleError extends Error {
  code: string
  details: unknown
  constructor(code: string, message: string, details?: unknown) {
    super(message)
    this.code = code
    this.details = details
  }
}

export function apiError(error: unknown): ApiErrorBody | null {
  if (error instanceof SampleError) return { error: error.message, code: error.code, details: error.details }
  if (error instanceof AxiosError) {
    const data = error.response?.data as Partial<ApiErrorBody> | undefined
    if (data && typeof data.error === 'string') return { error: data.error, code: data.code ?? 'ERROR', details: data.details }
  }
  return null
}

export const errorCode = (error: unknown) => apiError(error)?.code ?? null

/** The sentence to show a person for any failed request. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const body = apiError(error)
  if (body) return body.error
  if (error instanceof AxiosError && !error.response) return 'Cannot reach the server. Check your connection.'
  return fallback
}
