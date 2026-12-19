import { useEffect, useRef } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { PageSpinner } from '../components/ui'
import { HOME } from '../navigation'
import type { Role } from '../types'
import { useAuth } from './context'

export function RequireRole({ roles }: { roles: Role[] }) {
  const { user, ready } = useAuth()
  const location = useLocation()
  // Preserve a direct link for a visitor, but never pass a signed-out user's
  // current page to the next account on the same device.
  const hadSession = useRef(false)
  useEffect(() => {
    if (user) hadSession.current = true
  }, [user])

  if (!ready) return <PageSpinner />
  if (!user) {
    const from = hadSession.current ? undefined : location.pathname + location.search + location.hash
    return <Navigate to="/login" replace state={{ from }} />
  }
  if (!roles.includes(user.role)) return <Navigate to={HOME[user.role]} replace />
  return <Outlet />
}
