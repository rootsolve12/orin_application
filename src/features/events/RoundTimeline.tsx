import { ListOrdered } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { Markdown } from '@/components/Markdown'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDateTime, formatRange } from '@/lib/dates'
import type { Round } from '@/lib/database.types'
import { cn } from '@/lib/utils'
import { ROUND_TYPE_LABEL, roundState } from './rounds'

/** The event's own rounds, in the organizer's order, as a vertical timeline. */
export function RoundTimeline({ rounds }: { rounds: Round[] | undefined }) {
  if (rounds === undefined) return <Skeleton className="h-32 w-full" />
  if (rounds.length === 0) return <EmptyState icon={ListOrdered} title="The organizers haven’t announced the rounds yet." />
  return (
    <ol className="flex flex-col gap-4">
      {rounds.map((r, i) => {
        const state = roundState(r)
        return (
          <li key={r.id} className={cn('relative overflow-hidden rounded-2xl border p-5', state === 'live' ? 'border-primary bg-primary-soft' : 'border-border bg-surface-muted')}>
            <span aria-hidden className="pointer-events-none absolute -top-3 right-4 text-7xl font-bold text-foreground/[0.06] select-none">
              {String(i + 1).padStart(2, '0')}
            </span>
            <div className="relative flex flex-wrap items-center gap-2">
              <span
                aria-hidden
                className={cn(
                  'flex size-7 items-center justify-center rounded-full text-xs font-semibold',
                  state === 'done' && 'bg-success text-white',
                  state === 'live' && 'bg-primary text-primary-foreground',
                  state === 'upcoming' && 'bg-surface-3 text-muted-foreground',
                )}
              >
                {i + 1}
              </span>
              <h3 className="font-semibold">{r.name}</h3>
              {state === 'live' && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">
                  <span aria-hidden className="size-1.5 rounded-full bg-current" /> Live
                </span>
              )}
              <span className="rounded-full bg-surface-muted px-2 py-0.5 text-xs">{ROUND_TYPE_LABEL[r.type]}</span>
              {state === 'live' && r.ends_at && (
                <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary">
                  Open until {formatDateTime(r.ends_at)}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-sm text-muted-foreground">{formatRange(r.starts_at, r.ends_at)}</p>
            {r.cutoff && <p className="text-xs text-muted-foreground">Top {r.cutoff} advance</p>}
            <Markdown className="mt-2">{r.instructions}</Markdown>
          </li>
        )
      })}
    </ol>
  )
}
