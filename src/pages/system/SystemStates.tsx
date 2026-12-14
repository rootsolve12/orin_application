import { Ban, Wrench, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/ui/button'
import { usePlatformStatus } from '@/features/platform/api'

function Centered({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <div data-shell="student" className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background p-6 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-primary-soft text-primary">
        <Icon className="size-6" aria-hidden />
      </span>
      <h1 className="text-xl font-semibold">{title}</h1>
      {children}
    </div>
  )
}

/** The account was suspended by a platform admin. Shows the reason they gave. */
export function AccountSuspended() {
  const { profile, signOut } = useAuth()
  return (
    <Centered icon={Ban} title="Your account is suspended">
      <p className="max-w-md text-muted-foreground">
        You can’t use Orin right now.{profile?.suspended_reason ? ` Reason given: ${profile.suspended_reason}` : ''}
      </p>
      <p className="max-w-md text-sm text-muted-foreground">If you think this is a mistake, contact your college admin.</p>
      <Button variant="secondary" onClick={() => void signOut()}>
        Sign out
      </Button>
    </Centered>
  )
}

/** A super admin turned on maintenance mode. Everyone else waits it out. */
export function Maintenance() {
  const status = usePlatformStatus()
  const { signOut } = useAuth()
  return (
    <Centered icon={Wrench} title="Orin is down for maintenance">
      <p className="max-w-md text-muted-foreground">{status.data?.maintenance_message || 'We’ll be back shortly. Your work is saved.'}</p>
      <Button variant="secondary" onClick={() => void signOut()}>
        Sign out
      </Button>
    </Centered>
  )
}
