import { Navigate, Outlet } from 'react-router-dom'
import { RouteFallback } from '@/components/feedback/RouteFallback'
import { useGetProfileQuery } from '@/features/profile/profileApi'

/** Patients complete their profile once, right after registering, before using the app. */
export function RequireProfile() {
  const { data: profile, isLoading, isFetching, isError } = useGetProfileQuery()
  if (isLoading || (isFetching && !profile)) return <RouteFallback />
  if (!isError && !profile) return <Navigate to="/app/profile" replace />
  return <Outlet />
}
