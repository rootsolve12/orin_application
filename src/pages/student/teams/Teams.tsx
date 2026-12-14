import { Users } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { SkeletonCards } from '@/components/ui/skeleton'
import { useMyTeams } from '@/features/teams/api'
import { initials } from '@/lib/avatar'
import { formatRange } from '@/lib/dates'
import { cn } from '@/lib/utils'

/** Every team I'm on. */
export function Teams() {
  const teams = useMyTeams()
  return (
    <>
      <PageHeader overline="My events" title="Teams" description="Chat, tasks and files for every team you’re on." />
      {teams.isPending ? (
        <SkeletonCards count={3} />
      ) : !teams.data?.length ? (
        <EmptyState
          icon={Users}
          title="You’re not on a team yet"
          body="Create or join a team when you register for a team event."
          action={
            <Button asChild>
              <Link to="/explore">Find team events</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {teams.data.map((t) => (
            <li key={t.id}>
              <Link to={`/teams/${t.id}`} className="flex gap-4 rounded-[var(--radius-card)] border border-border bg-surface p-5 hover:shadow-[var(--shadow-2)]">
                <div className={cn('grid size-12 shrink-0 place-items-center rounded-xl text-lg font-semibold text-white', 'bg-[linear-gradient(135deg,#5A3FE0,#12A594)]')}>{initials(t.name)}</div>
                <div className="min-w-0">
                  <h3 className="truncate font-semibold">{t.name}</h3>
                  <p className="truncate text-sm text-text-2">{t.event?.title ?? 'Event'}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t.memberIds.length} {t.memberIds.length === 1 ? 'member' : 'members'}
                    {t.event?.starts_at ? ` · ${formatRange(t.event.starts_at, t.event.ends_at)}` : ''}
                  </p>
                  {t.event && <StatusBadge status={t.event.status} className="mt-2" />}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
