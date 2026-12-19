import type { User } from '../types'
import { api, SAMPLE_TOKEN_PREFIX, SampleError, TOKEN_KEY } from './client'
import { orSample, samplePause } from './sample'
import { SAMPLE_USERS } from './sample-data'

export interface LoginResult {
  token: string
  user: User
}

export function login(email: string, password: string): Promise<LoginResult> {
  return orSample(
    async () => (await api.post<LoginResult>('/auth/login', { email, password })).data,
    async () => {
      await samplePause()
      const user = SAMPLE_USERS.find((u) => u.email === email.trim().toLowerCase())
      if (!user || !password) throw new SampleError('BAD_CREDENTIALS', 'Email or password is not right')
      return { token: `${SAMPLE_TOKEN_PREFIX}${user.email}`, user }
    },
  )
}

export function me(): Promise<User> {
  return orSample(
    async () => (await api.get<User>('/auth/me')).data,
    () => {
      const email = (localStorage.getItem(TOKEN_KEY) ?? '').slice(SAMPLE_TOKEN_PREFIX.length)
      const user = SAMPLE_USERS.find((u) => u.email === email)
      if (!user) throw new SampleError('UNAUTHENTICATED', 'Please sign in')
      return user
    },
  )
}
