import { ClipboardCheck } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { useEvent } from '@/features/events/api'
import { useQueue } from '@/features/evaluate/api'
import { cn } from '@/lib/utils'

const STATUS = { todo: 'To review', draft: 'Draft', done: 'Evaluated', conflict: 'Conflict' } as const
type Filter = 'all' | keyof typeof STATUS

/** The blind review queue for one event (atlas EVA-03W, EVA-12W, EVA-13W). */
export function ReviewQueue() {
  const { eventId } = useParams()
  const event = useEvent(eventId)
  const queue = useQueue(eventId)
  const [filter, setFilter] = useState<Filter>('all')
  const rows = (queue.data ?? []).filter((q) => filter === 'all' || q.status === filter)

  return (
    <div className="grid gap-5">
      <PageHeader overline="Evaluate" title={event.data ? `${event.data.title} · Review queue` : 'Review queue'} description="Entries are anonymous. Declare a conflict if you know the team." />
      <Segmented
        label="Filter"
        value={filter}
        onChange={setFilter}
        options={[{ value: 'all', label: 'All' }, ...(Object.keys(STATUS) as (keyof typeof STATUS)[]).map((k) => ({ value: k, label: STATUS[k] }))]}
        className="self-start"
      />
      {queue.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : queue.isError ? (
        <EmptyState icon={ClipboardCheck} title="Can’t open this queue" body={queue.error.message} />
      ) : rows.length === 0 ? (
        <EmptyState icon={ClipboardCheck} title="Nothing here" body="Entries appear once teams submit." />
      ) : (
        <div className="overflow-hidden rounded-lg border bg-card">
          {rows.map((q) => (
            <Link key={q.submission_id} to={`/evaluate/${eventId}/${q.submission_id}`} className="flex items-center gap-4 border-b px-4 py-3 text-[13px] last:border-b-0 hover:bg-sunken">
              <span className="w-24 font-mono font-semibold">{q.label}</span>
              <span className="flex-1 text-muted-foreground">{q.round_name}</span>
              {q.my_total !== null && <span className="tabular-nums">{q.my_total}</span>}
              <span className={cn('rounded-md bg-sunken px-2 py-0.5 text-[12px] font-medium', q.status === 'done' && 'bg-success-soft text-success', q.status === 'conflict' && 'bg-warning-soft text-warning')}>
                {STATUS[q.status]}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
