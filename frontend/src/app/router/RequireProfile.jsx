import { Navigate, Outlet } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { selectUser } from '@/features/auth/authSlice'
import { RouteFallback } from '@/components/feedback/RouteFallback'
import { useGetProfileStatusQuery } from '@/features/profile/profileApi'
import { ErrorState } from '@/components/feedback/ErrorState'

/** Patients complete their profile once, right after registering, before using the app. */
export function RequireProfile() {
  const complete = useSelector(selectUser)?.profileComplete
  const { data: exists, isLoading, isError, refetch } = useGetProfileStatusQuery(undefined, {
    skip: complete !== undefined,
  })
  if (complete === true) return <Outlet />
  if (complete === false) return <Navigate to="/app/profile" replace />
  if (isLoading) return <RouteFallback />
  if (isError) return <ErrorState onRetry={refetch} />
  if (!exists) return <Navigate to="/app/profile" replace />
  return <Outlet />
}
