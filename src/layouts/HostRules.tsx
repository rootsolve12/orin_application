import { Navigate, Outlet, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { isSplit, isStaffHost, isStaffPath, staffUrl } from '@/lib/host'
import { NotFound } from '@/pages/NotFound'

const STAFF_HOST_OK = ['/forgot-password', '/terms', '/privacy', '/cookies', '/refunds', '/contact', '/trust', '/onboarding']

/** With a separate staff address: staff pages answer only there, and nothing else answers there. */
export function HostRules() {
  const { pathname } = useLocation()
  if (!isSplit()) return <Outlet />

  if (isStaffHost()) {
    if (isStaffPath(pathname) || STAFF_HOST_OK.includes(pathname)) return <Outlet />
    return <Navigate to="/staff" replace />
  }

  if (pathname === '/staff') return <NotFound />
  if (isStaffPath(pathname)) {
    return (
      <div data-shell="college" className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background p-6 text-center">
        <h1 className="text-xl font-semibold">This area has its own address</h1>
        <p className="max-w-sm text-muted-foreground">Admin pages are not served here. Sign in at the staff address.</p>
        <Button asChild>
          <a href={staffUrl('/staff')}>Go to staff sign-in</a>
        </Button>
      </div>
    )
  }
  return <Outlet />
}
