import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { login, me } from '../api/auth'
import { SIGNED_OUT_EVENT, TOKEN_KEY } from '../api/client'
import type { User } from '../types'
import { AuthContext, type AuthState } from './context'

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
      .then((current) => {
        if (!cancelled) setUser(current)
      })
      .catch(() => {
        localStorage.removeItem(TOKEN_KEY)
      })
      .finally(() => {
        if (!cancelled) setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const onSignedOut = () => setUser(null)
    window.addEventListener(SIGNED_OUT_EVENT, onSignedOut)
    return () => window.removeEventListener(SIGNED_OUT_EVENT, onSignedOut)
  }, [])

  const signIn = useCallback(async (email: string, password: string) => {
    const result = await login(email, password)
    localStorage.setItem(TOKEN_KEY, result.token)
    setUser(result.user)
    return result.user
  }, [])

  const signOut = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    setUser(null)
  }, [])

  const value = useMemo<AuthState>(() => ({ user, ready, signIn, signOut }), [user, ready, signIn, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
