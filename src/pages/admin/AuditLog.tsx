import { ScrollText } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { ResponsiveTable } from '@/components/ResponsiveTable'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { AUDIT_PAGE_SIZE, useAllColleges, useAuditLog } from '@/features/admin/api'
import { AUDIT_FILTERS, describeAction } from '@/features/admin/audit'
import { usePeople } from '@/features/college/api'
import { formatDateTime } from '@/lib/dates'

export function AuditLog() {
  const [page, setPage] = useState(0)
  const [action, setAction] = useState('')
  const log = useAuditLog(page, action)
  const people = usePeople(log.data?.rows.flatMap((r) => (r.actor_id ? [r.actor_id] : [])))
  const colleges = useAllColleges()
  const collegeName = new Map((colleges.data ?? []).map((c) => [c.id, c.name]))
  const total = log.data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE))

  return (
    <>
      <PageHeader title="Activity log" description="Every privileged action on Orin, newest first. Entries cannot be edited or deleted." />
      <Select
        aria-label="Filter by action"
        value={action}
        onChange={(e) => {
          setAction(e.target.value)
          setPage(0)
        }}
        className="sm:w-48"
      >
        {AUDIT_FILTERS.map((f) => (
          <option key={f.value} value={f.value}>
            {f.label}
          </option>
        ))}
      </Select>
      <ResponsiveTable
        caption="Activity log"
        rows={log.data?.rows}
        rowKey={(r) => String(r.id)}
        loading={<Skeleton className="h-60 w-full" />}
        empty={<EmptyState icon={ScrollText} title="Nothing logged yet." />}
        columns={[
          { key: 'when', header: 'When', cell: (r) => formatDateTime(r.created_at) },
          {
            key: 'what',
            header: 'What happened',
            cell: (r) => (
              <span>
                <span className="font-medium">{r.actor_id ? (people.data?.get(r.actor_id)?.full_name ?? 'Someone') : 'Orin'}</span>{' '}
                {describeAction(r.action)}
                {typeof r.meta.reason === 'string' && (
                  <span className="block text-xs text-muted-foreground">Reason: {r.meta.reason}</span>
                )}
              </span>
            ),
          },
          { key: 'college', header: 'College', cell: (r) => (r.college_id ? (collegeName.get(r.college_id) ?? '') : ''), hideOnMobile: true },
        ]}
      />
      {total > AUDIT_PAGE_SIZE && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Page {page + 1} of {pages}
          </span>
          <span className="flex gap-2">
            <Button variant="secondary" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
              Newer
            </Button>
            <Button variant="secondary" size="sm" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>
              Older
            </Button>
          </span>
        </div>
      )}
    </>
  )
}
