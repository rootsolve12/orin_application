import { ClearableSearch } from '@/components/motion/ClearableSearch'
import { UserMinus, Users } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { ResponsiveTable } from '@/components/ResponsiveTable'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useCollegeEvents, useCollegeOrganizers, useRevokeOrganizer } from '@/features/college/api'
import { ReasonDialog } from '@/features/college/ReasonDialog'
import { Avatar } from '@/features/profile/Avatar'
import { formatDate } from '@/lib/dates'

export function CollegeOrganizers() {
  const organizers = useCollegeOrganizers()
  const events = useCollegeEvents()
  const revoke = useRevokeOrganizer()
  const [query, setQuery] = useState('')
  const [target, setTarget] = useState<{ id: string; name: string } | null>(null)

  const eventCount = new Map<string, number>()
  for (const e of events.data ?? []) eventCount.set(e.created_by, (eventCount.get(e.created_by) ?? 0) + 1)

  const q = query.trim().toLowerCase()
  const rows = organizers.data?.filter((o) => !q || o.full_name.toLowerCase().includes(q))

  return (
    <>
      <PageHeader title="Organizers" description="Everyone allowed to host events under your college." />
      <div className="max-w-sm">
        <ClearableSearch placeholder="Search by name" aria-label="Search organizers" value={query} onValueChange={setQuery} />
      </div>
      <ResponsiveTable
        caption="Organizers"
        rows={rows}
        rowKey={(o) => o.id}
        loading={<Skeleton className="h-40 w-full" />}
        empty={
          <EmptyState
            icon={Users}
            title={q ? 'No organizer matches that name.' : 'No organizers yet. Approve a request to add one.'}
            action={
              !q && (
                <Button asChild size="sm">
                  <Link to="/college/requests">Organizer requests</Link>
                </Button>
              )
            }
          />
        }
        columns={[
          {
            key: 'name',
            header: 'Organizer',
            cell: (o) => (
              <span className="flex items-center gap-3">
                <Avatar name={o.full_name} url={o.avatar_url} className="size-8" />
                <span>
                  <span className="block font-medium">{o.full_name}</span>
                  {o.headline && <span className="block text-xs text-muted-foreground">{o.headline}</span>}
                </span>
              </span>
            ),
          },
          { key: 'events', header: 'Events submitted', cell: (o) => eventCount.get(o.id) ?? 0 },
          { key: 'joined', header: 'On Orin since', cell: (o) => formatDate(o.created_at), hideOnMobile: true },
          {
            key: 'actions',
            header: '',
            className: 'text-right',
            cell: (o) => (
              <Button variant="ghost" size="sm" onClick={() => setTarget({ id: o.id, name: o.full_name })}>
                <UserMinus /> Remove access
              </Button>
            ),
          },
        ]}
      />
      <ReasonDialog
        open={target !== null}
        onOpenChange={(o) => !o && setTarget(null)}
        title={`Remove ${target?.name ?? ''} as an organizer?`}
        description="They go back to a student account and lose access to every event team at your college. Events they owned pass to you."
        confirmLabel="Remove access"
        danger
        required
        pending={revoke.isPending}
        onConfirm={(reason) => target && revoke.mutate({ userId: target.id, reason }, { onSuccess: () => setTarget(null) })}
      />
    </>
  )
}
