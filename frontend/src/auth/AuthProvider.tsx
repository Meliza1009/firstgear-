import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { login, me } from '../api/auth'
import { SIGNED_OUT_EVENT, TOKEN_KEY } from '../api/client'
import { getSettings } from '../api/lookups'
import { setSchoolOffset } from '../lib/format'
import type { User } from '../types'
import { AuthContext, type AuthState } from './context'

async function prepareSession(user: User) {
  const settings = await getSettings().catch(() => null)
  setSchoolOffset(settings?.clock_offset_seconds)
  return user
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (!localStorage.getItem(TOKEN_KEY)) {
      setReady(true)
      return
    }
    me()
      .then(prepareSession)
      .then((current) => {
        if (!cancelled) setUser(current)
      })
      .catch(() => {
        if (!cancelled) localStorage.removeItem(TOKEN_KEY)
      })
      .finally(() => {
        if (!cancelled) setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const onSignedOut = () => {
      setSchoolOffset(0)
      setUser(null)
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === TOKEN_KEY || event.key === null) window.location.reload()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener(SIGNED_OUT_EVENT, onSignedOut)
    return () => {
      window.removeEventListener(SIGNED_OUT_EVENT, onSignedOut)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string, demo = false) => {
    const result = await login(email, password, demo)
    localStorage.setItem(TOKEN_KEY, result.token)
    await prepareSession(result.user)
    if (localStorage.getItem(TOKEN_KEY) !== result.token) throw new Error('Session expired.')
    setUser(result.user)
    return result.user
  }, [])

  const signOut = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    setSchoolOffset(0)
    setUser(null)
  }, [])

  const value = useMemo<AuthState>(() => ({ user, ready, signIn, signOut }), [user, ready, signIn, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
