import { useEffect, useRef } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { homeForRole } from '@/features/auth/paths'
import { selectAuth, selectIsAuthenticated, selectRole, sessionVerified } from '@/features/auth/authSlice'
import { useMeQuery } from '@/features/auth/authApi'
import { RouteFallback } from '@/components/feedback/RouteFallback'
import { ErrorState } from '@/components/feedback/ErrorState'
import i18n from '@/app/providers/i18n'
import { AppShell, DashboardPage, DoctorDashboardPage, DoctorShell } from './lazyPages'

function VerifySession({ role, pathname }) {
  const dispatch = useDispatch()
  const warmup = useRef(null)
  const { currentData, isError, refetch } = useMeQuery(undefined, { refetchOnMountOrArgChange: true })
  useEffect(() => {
    // Warm only public JS and translation files for a protected reload while /me runs.
    if (role === 'patient' && /^\/app(?:\/|$)/.test(pathname)) {
      warmup.current = Promise.allSettled([
        AppShell.preload(), i18n.loadNamespaces(['patient', 'auth', 'documents', 'health']),
        pathname === '/app' ? DashboardPage.preload() : null,
      ])
    } else if (role === 'doctor' && /^\/doctor(?:\/|$)/.test(pathname)) {
      warmup.current = Promise.allSettled([
        DoctorShell.preload(), i18n.loadNamespaces(['clinic', 'doctor', 'auth']),
        pathname === '/doctor' ? DoctorDashboardPage.preload() : null,
      ])
    }
  }, [role, pathname])
  useEffect(() => {
    if (!currentData?.user) return
    let live = true
    void Promise.resolve(warmup.current).then(() => {
      if (live) dispatch(sessionVerified(currentData.user))
    })
    return () => { live = false }
  }, [currentData, dispatch])
  if (isError) return <ErrorState onRetry={refetch} />
  return <RouteFallback />
}

/**
 * Protects a route group. Signed-out visitors go to /login and come back afterwards;
 * a signed-in user of the wrong role is sent to their own space instead.
 * The check here is for experience only: the real backend enforces roles on every request.
 */
export function RequireAuth({ role }) {
  const isAuthenticated = useSelector(selectIsAuthenticated)
  const userRole = useSelector(selectRole)
  const location = useLocation()
  const { verified } = useSelector(selectAuth)

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  if (!verified) return <VerifySession role={userRole} pathname={location.pathname} />
  if (role && userRole !== role) {
    return <Navigate to={homeForRole(userRole)} replace />
  }
  return <Outlet />
}

/** Login and register are for signed-out visitors; signed-in users go straight to their space. */
export function GuestOnly() {
  const isAuthenticated = useSelector(selectIsAuthenticated)
  const userRole = useSelector(selectRole)
  const { verified } = useSelector(selectAuth)
  if (isAuthenticated && !verified) return <VerifySession />
  if (isAuthenticated) return <Navigate to={homeForRole(userRole)} replace />
  return <Outlet />
}
