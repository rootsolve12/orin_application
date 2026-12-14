import { Link, Outlet } from 'react-router'
import { useAuth } from '@/auth/useAuth'
import { Logo } from '@/components/Logo'
import { OfflineBanner } from '@/components/OfflineBanner'
import { Button } from '@/components/ui/button'
import { StudentShell } from './shells'

/** Explore and event pages are public. Signed-in people see them inside their usual shell. */
export function BrowseShell() {
  const { session, initializing, profile } = useAuth()
  if (initializing) return null
  if (session && profile?.onboarded_at) return <StudentShell />
  return (
    <div data-shell="student" className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/">
            <Logo />
          </Link>
          <nav className="flex items-center gap-2">
            <Button variant="ghost" asChild>
              <Link to="/explore">Explore</Link>
            </Button>
            {session ? (
              <Button asChild>
                <Link to="/onboarding">Finish setup</Link>
              </Button>
            ) : (
              <Button asChild>
                <Link to="/sign-in">Sign in</Link>
              </Button>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
        <OfflineBanner />
        <Outlet />
      </main>
    </div>
  )
}
