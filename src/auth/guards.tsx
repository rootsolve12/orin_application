import type { ReactNode } from 'react'
import { Link, Navigate, Outlet, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import type { AppRole } from '@/lib/database.types'
import { canAccess, homePathFor } from '@/lib/roles'
import { usePlatformStatus } from '@/features/platform/api'
import { AccountSuspended, Maintenance } from '@/pages/system/SystemStates'
import { useAuth } from './useAuth'

function FullPageSpinner() {
  return (
    <div role="status" aria-label="Loading" className="min-h-screen bg-background">
      <div className="fixed inset-y-0 left-0 hidden w-[248px] border-r border-border bg-sidebar p-4 lg:block">
        <Skeleton className="mb-6 h-7 w-24" />
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="mb-2 h-8 w-full" />
        ))}
      </div>
      <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-4 py-20 sm:px-6 lg:pl-[272px]">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  )
}

/** Atlas SYS-07W: you are signed in, but this area is for another role. */
export function PermissionDenied({ home }: { home: string }) {
  return (
    <div data-shell="student" className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background p-6 text-center">
      <p className="text-5xl font-semibold text-primary">403</p>
      <h1 className="text-xl font-semibold">You don’t have access to this page</h1>
      <p className="max-w-sm text-muted-foreground">This area is for a different role. If you think that is a mistake, ask your college admin or contact support.</p>
      <Button asChild>
        <Link to={home}>Back to my home</Link>
      </Button>
    </div>
  )
}

/** Signed in, onboarded, and (optionally) holding one of the given roles. */
export function RequireRole({ roles }: { roles?: readonly AppRole[] }) {
  const { session, initializing, profile, profileLoading } = useAuth()
  const location = useLocation()
  const status = usePlatformStatus()

  if (initializing || profileLoading) return <FullPageSpinner />
  if (!session) return <Navigate to="/sign-in" replace state={{ from: location.pathname }} />
  if (!profile?.onboarded_at) return <Navigate to="/onboarding" replace />
  if (profile.suspended_at) return <AccountSuspended />
  if (status.data?.maintenance && profile.role !== 'super_admin') return <Maintenance />
  if (roles && !canAccess(profile.role, roles)) return <PermissionDenied home={homePathFor(profile)} />
  return <Outlet />
}

/** Signed in but not yet onboarded. */
export function RequireOnboarding() {
  const { session, initializing, profile, profileLoading } = useAuth()
  if (initializing || profileLoading) return <FullPageSpinner />
  if (!session) return <Navigate to="/sign-in" replace />
  if (profile?.onboarded_at) return <Navigate to={homePathFor(profile)} replace />
  return <Outlet />
}

/** Sign-in and sign-up pages: send signed-in people to their home. */
export function RedirectIfSignedIn() {
  const { session, initializing, profile, profileLoading } = useAuth()
  if (initializing || (session && profileLoading)) return <FullPageSpinner />
  if (session) return <Navigate to={homePathFor(profile)} replace />
  return <Outlet />
}

/** The public landing page. Signed-in people go to their own home instead of seeing it. */
export function LandingEntry({ children }: { children: ReactNode }) {
  const { session, profile, profileLoading } = useAuth()
  if (session && profileLoading) return <FullPageSpinner />
  if (session && profile) return <Navigate to={homePathFor(profile)} replace />
  return <>{children}</>
}
