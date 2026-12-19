import type { User } from '../types'
import { api, SAMPLE_TOKEN_PREFIX, SampleError, TOKEN_KEY } from './client'
import { isDemoSession, sampleEnabled, samplePause } from './sample'
import { demoAccounts, demoPasswords, SAMPLE_USERS } from './sample-data'

export interface LoginResult {
  token: string
  user: User
}

// Older sessions may omit email or non-applicable role IDs.
function publicUser(user: User, email = ''): User {
  return { ...user, email: user.email || email, learnerId: user.learnerId ?? null, instructorId: user.instructorId ?? null }
}

function demoUser(email: string) {
  const account = SAMPLE_USERS.find(user => user.email === email) ?? demoAccounts.find(account => account.user.email === email)?.user
  return account?.isActive === false ? undefined : account
}

export async function login(email: string, password: string, demo = false): Promise<LoginResult> {
  const address = email.trim().toLowerCase()
  if (sampleEnabled) {
    const created = demoAccounts.find(account => account.user.email === address)
    const user = demoUser(address)
    const demoPassword = user && (created?.password ?? demoPasswords.get(user.id) ?? 'sample')
    if (demo || created || password === demoPassword) {
      await samplePause()
      if (!user || (!demo && password !== demoPassword)) throw new SampleError('BAD_CREDENTIALS', 'The email or password is incorrect.')
      return { token: `${SAMPLE_TOKEN_PREFIX}${user.email}`, user }
    }
  }
  const { data } = await api.post<LoginResult>('/auth/login', { email: address, password })
  return { token: data.token, user: publicUser(data.user, address) }
}

export async function me(): Promise<User> {
  if (isDemoSession()) {
    const user = demoUser((localStorage.getItem(TOKEN_KEY) ?? '').slice(SAMPLE_TOKEN_PREFIX.length))
    if (!user) throw new SampleError('UNAUTHENTICATED', 'Please sign in')
    return user
  }
  return publicUser((await api.get<User>('/auth/me')).data)
}
