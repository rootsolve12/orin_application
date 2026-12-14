import { ClearableSearch } from '@/components/motion/ClearableSearch'
import { Building2, Pause, Play } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { ResponsiveTable } from '@/components/ResponsiveTable'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useAllColleges, usePlatformEvents, useSetCollegeStatus } from '@/features/admin/api'
import { bucketOf } from '@/features/college/queue'
import { ReasonDialog } from '@/features/college/ReasonDialog'
import type { College } from '@/lib/database.types'
import { formatDate } from '@/lib/dates'
import { cn } from '@/lib/utils'

export function Colleges() {
  const colleges = useAllColleges()
  const events = usePlatformEvents()
  const setStatus = useSetCollegeStatus()
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'' | College['status']>('')
  const [target, setTarget] = useState<College | null>(null)

  const counts = new Map<string, { live: number; total: number }>()
  for (const e of events.data ?? []) {
    const c = counts.get(e.college_id) ?? { live: 0, total: 0 }
    c.total += 1
    if (bucketOf(e.status) === 'live') c.live += 1
    counts.set(e.college_id, c)
  }

  const q = query.trim().toLowerCase()
  const rows = colleges.data?.filter(
    (c) => (!statusFilter || c.status === statusFilter) && (!q || `${c.name} ${c.city ?? ''}`.toLowerCase().includes(q)),
  )
  const suspending = target?.status === 'active'

  return (
    <>
      <PageHeader title="Colleges" description="Every college on Orin. Suspending one hides its events and stops new ones going live." />
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="sm:w-full sm:max-w-sm">
          <ClearableSearch placeholder="Search by name or city" aria-label="Search colleges" value={query} onValueChange={setQuery} />
        </div>
        <Select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="sm:w-44"
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </Select>
      </div>
      <ResponsiveTable
        caption="Colleges"
        rows={rows}
        rowKey={(c) => c.id}
        loading={<Skeleton className="h-40 w-full" />}
        empty={<EmptyState icon={Building2} title={q || statusFilter ? 'No college matches.' : 'No colleges yet. Approve a college admin request to add one.'} />}
        columns={[
          {
            key: 'name',
            header: 'College',
            cell: (c) => (
              <span>
                <span className="block font-medium">{c.name}</span>
                {c.city && <span className="block text-xs text-muted-foreground">{c.city}</span>}
              </span>
            ),
          },
          {
            key: 'status',
            header: 'Status',
            cell: (c) => (
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-xs font-medium',
                  c.status === 'active' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
                )}
              >
                {c.status === 'active' ? 'Active' : 'Suspended'}
              </span>
            ),
          },
          { key: 'live', header: 'Live events', cell: (c) => (events.data ? (counts.get(c.id)?.live ?? 0) : '–') },
          { key: 'total', header: 'All events', cell: (c) => (events.data ? (counts.get(c.id)?.total ?? 0) : '–'), hideOnMobile: true },
          { key: 'joined', header: 'Joined', cell: (c) => formatDate(c.created_at), hideOnMobile: true },
          {
            key: 'actions',
            header: '',
            className: 'text-right',
            cell: (c) => (
              <Button variant="ghost" size="sm" onClick={() => setTarget(c)}>
                {c.status === 'active' ? (
                  <>
                    <Pause /> Suspend
                  </>
                ) : (
                  <>
                    <Play /> Restore
                  </>
                )}
              </Button>
            ),
          },
        ]}
      />
      <ReasonDialogFor
        target={target}
        suspending={suspending}
        pending={setStatus.isPending}
        onClose={() => setTarget(null)}
        onConfirm={(reason) =>
          target &&
          setStatus.mutate(
            { collegeId: target.id, status: suspending ? 'suspended' : 'active', reason },
            { onSuccess: () => setTarget(null) },
          )
        }
      />
    </>
  )
}

function ReasonDialogFor({
  target,
  suspending,
  pending,
  onClose,
  onConfirm,
}: {
  target: College | null
  suspending: boolean
  pending: boolean
  onClose: () => void
  onConfirm: (reason: string) => void
}) {
  return (
    <ReasonDialog
      open={target !== null}
      onOpenChange={(o) => !o && onClose()}
      title={suspending ? `Suspend ${target?.name ?? ''}?` : `Restore ${target?.name ?? ''}?`}
      description={
        suspending
          ? 'Its events disappear from Explore and nothing new can go live until you restore it. The reason is saved in the audit log.'
          : 'Its events become visible again and organizers can publish new ones.'
      }
      confirmLabel={suspending ? 'Suspend college' : 'Restore college'}
      danger={suspending}
      required
      pending={pending}
      onConfirm={onConfirm}
    />
  )
}
