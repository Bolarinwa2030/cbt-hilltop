import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { FullPageLoader } from '@/components/FullPageLoader'
import { useAuth } from '@/features/auth/AuthProvider'
import type { Role } from '@/features/auth/types'
import { ForbiddenPage } from '@/pages/errors/ForbiddenPage'
import { paths, roleHome } from './paths'

/** Everything below this requires a signed-in user. */
export function RequireAuth() {
  const { status, user } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <FullPageLoader label="Checking your session" />
  if (status === 'unauthenticated') {
    return <Navigate to={paths.login} replace state={{ from: location.pathname + location.search }} />
  }
  // First login with a temporary password: nothing else is reachable until they choose their own.
  if (user?.mustChangePassword && location.pathname !== '/account/password') return <Navigate to="/account/password" replace />
  return <Outlet />
}

/** Role is fixed per account, so a wrong-role visit is a 403, not a redirect. */
export function RequireRole({ roles }: { roles: Role[] }) {
  const { user } = useAuth()
  if (!user) return null
  return roles.includes(user.role) ? <Outlet /> : <ForbiddenPage />
}

/** Keeps signed-in users away from the login screen. */
export function RedirectIfAuthed() {
  const { user, status } = useAuth()
  if (status === 'loading') return <FullPageLoader />
  return user ? <Navigate to={roleHome[user.role]} replace /> : <Outlet />
}

export function RootRedirect() {
  const { user, status } = useAuth()
  if (status === 'loading') return <FullPageLoader />
  return <Navigate to={user ? roleHome[user.role] : paths.login} replace />
}
