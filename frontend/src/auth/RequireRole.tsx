import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { PageSpinner } from '../components/ui'
import { HOME } from '../navigation'
import type { Role } from '../types'
import { useAuth } from './context'

export function RequireRole({ roles }: { roles: Role[] }) {
  const { user, ready } = useAuth()
  const location = useLocation()

  if (!ready) return <PageSpinner />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }} />
  if (!roles.includes(user.role)) return <Navigate to={HOME[user.role]} replace />
  return <Outlet />
}
