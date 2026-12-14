import { FolderKanban, Plus } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { SkeletonCards } from '@/components/ui/skeleton'
import { useEventsByIds } from '@/features/events/api'
import { useProjects } from '@/features/projects/api'
import { initials } from '@/lib/avatar'
import { bannerClass } from '@/lib/banner'
import { relative } from '@/lib/dates'
import { cn } from '@/lib/utils'

/** Project Studio home (atlas STU-38W). */
export function ProjectStudio() {
  const projects = useProjects()
  const events = useEventsByIds(projects.data ? [...new Set(projects.data.flatMap((p) => (p.event_id ? [p.event_id] : [])))] : undefined)
  return (
    <>
      <PageHeader
        overline="My events"
        title="Projects"
        description="Your projects across events: files, versions and submissions."
        actions={
          <Button asChild>
            <Link to="/projects/new">
              <Plus /> New project
            </Link>
          </Button>
        }
      />
      {projects.isPending ? (
        <SkeletonCards count={3} />
      ) : !projects.data?.length ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          body="Start a project to keep its files and versions in one place and submit it to a round when you’re ready."
          action={
            <Button asChild>
              <Link to="/projects/new">New project</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.data.map((p) => (
            <li key={p.id}>
              <Link to={`/projects/${p.id}`} className="flex h-full flex-col gap-3 rounded-[var(--radius-card)] border border-border bg-surface p-5 hover:shadow-[var(--shadow-2)]">
                <div className="flex items-center gap-3">
                  <div className={cn('grid size-12 shrink-0 place-items-center rounded-xl text-lg font-semibold text-white', bannerClass(p.id))}>{initials(p.name)}</div>
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold">{p.name}</h3>
                    <p className="truncate text-sm text-text-2">{p.event_id ? (events.data?.get(p.event_id)?.title ?? 'Event') : 'Not linked to an event'}</p>
                  </div>
                </div>
                {p.pitch && <p className="text-sm">{p.pitch}</p>}
                <p className="mt-auto text-xs text-muted-foreground">Updated {relative(p.updated_at)}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
