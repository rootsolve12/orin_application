import { FolderKanban } from 'lucide-react'
import { NavLink, Outlet, useParams } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { Count } from '@/components/ui/count'
import { Skeleton } from '@/components/ui/skeleton'
import { useEvent, useMyRegistration, useRounds } from '@/features/events/api'
import { useProject, useProjectFiles, useVersions } from '@/features/projects/api'
import type { ProjectContext } from '@/features/projects/context'
import { usePageCrumb } from '@/layouts/crumbs'
import { initials } from '@/lib/avatar'
import { bannerClass } from '@/lib/banner'
import { cn } from '@/lib/utils'

export function ProjectLayout() {
  const { projectId } = useParams()
  const project = useProject(projectId)
  const p = project.data
  const event = useEvent(p?.event_id ?? undefined)
  const rounds = useRounds(p?.event_id ?? undefined)
  const registration = useMyRegistration(p?.event_id ?? undefined)
  const files = useProjectFiles(projectId)
  const versions = useVersions(projectId)
  usePageCrumb(p?.name ?? 'Project')

  if (project.isPending) return <Skeleton className="h-40 w-full" />
  if (!p) return <EmptyState icon={FolderKanban} title="We couldn’t find that project" />

  const ctx: ProjectContext = { project: p, event: event.data ?? null, rounds: rounds.data ?? [], registration: registration.data ?? null }
  const tabs = [
    { to: '', label: 'Overview', end: true },
    { to: 'files', label: 'Files', count: files.data?.length },
    { to: 'repository', label: 'Repository' },
    { to: 'versions', label: 'Versions', count: versions.data?.length },
    { to: 'submission', label: 'Submission' },
    { to: 'feedback', label: 'Feedback' },
  ]
  const latest = versions.data?.[0]

  return (
    <>
      <header className="flex flex-wrap items-center gap-4">
        <div className={cn('grid size-16 shrink-0 place-items-center rounded-2xl text-2xl font-semibold text-white', bannerClass(p.id))}>{initials(p.name)}</div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">{p.name}</h1>
            {latest && <span className="rounded-md bg-surface-3 px-2 py-0.5 font-mono text-xs text-text-2">v{latest.number}</span>}
          </div>
          <p className="text-[14px] text-text-2">{[p.pitch, event.data?.title].filter(Boolean).join(' · ') || 'No pitch yet'}</p>
        </div>
      </header>
      <nav aria-label="Project" className="-mt-2 flex h-10 items-stretch gap-6 overflow-x-auto border-b border-border">
        {tabs.map((t) => (
          <NavLink
            key={t.label}
            to={t.to}
            end={t.end}
            className={({ isActive }) =>
              cn('-mb-px inline-flex items-center gap-1.5 border-b-2 border-transparent text-[14px] font-medium whitespace-nowrap text-muted-foreground hover:text-foreground', isActive && 'border-primary text-foreground')
            }
          >
            {t.label}
            {Boolean(t.count) && <Count value={t.count!} />}
          </NavLink>
        ))}
      </nav>
      <Outlet context={ctx} />
    </>
  )
}
