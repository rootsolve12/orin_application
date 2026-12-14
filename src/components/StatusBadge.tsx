import type { EventStatus } from '@/lib/database.types'
import { EVENT_STATUS, FLAG_BADGE, REJECTED_BADGE } from '@/lib/status'
import { cn } from '@/lib/utils'

type BadgeStatus = EventStatus | 'flagged' | 'rejected'

export function StatusBadge({ status, className }: { status: BadgeStatus; className?: string }) {
  const meta = status === 'flagged' ? FLAG_BADGE : status === 'rejected' ? REJECTED_BADGE : EVENT_STATUS[status]
  return (
    <span
      className={cn(
        'inline-flex h-[22px] items-center gap-[5px] whitespace-nowrap rounded-full px-2 text-xs font-medium',
        meta.className,
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {status === 'in_progress' ? <span className="m-shimmer-text">{meta.label}</span> : meta.label}
    </span>
  )
}
