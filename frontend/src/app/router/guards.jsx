import { useSelector } from 'react-redux'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { homeForRole } from '@/features/auth/paths'
import { selectIsAuthenticated, selectRole } from '@/features/auth/authSlice'

/**
 * Protects a route group. Signed-out visitors go to /login and come back afterwards;
 * a signed-in user of the wrong role is sent to their own space instead.
 * The check here is for experience only: the real backend enforces roles on every request.
 */
export function RequireAuth({ role }) {
  const isAuthenticated = useSelector(selectIsAuthenticated)
  const userRole = useSelector(selectRole)
  const location = useLocation()

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  if (role && userRole !== role) {
    return <Navigate to={homeForRole(userRole)} replace />
  }
  return <Outlet />
}

/** Login and register are for signed-out visitors; signed-in users go straight to their space. */
export function GuestOnly() {
  const isAuthenticated = useSelector(selectIsAuthenticated)
  const userRole = useSelector(selectRole)
  if (isAuthenticated) return <Navigate to={homeForRole(userRole)} replace />
  return <Outlet />
}
