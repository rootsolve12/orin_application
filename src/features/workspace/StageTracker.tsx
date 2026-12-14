import { Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Stage } from './stages'

export function StageTracker({ stages }: { stages: Stage[] }) {
  return (
    <ol className="flex gap-2 overflow-x-auto pb-1" aria-label="Your progress">
      {stages.map((s, i) => (
        <li key={s.key} className="flex min-w-28 flex-1 flex-col items-center gap-2 text-center">
          <div className="flex w-full items-center">
            <span className={cn('h-0.5 flex-1', i === 0 ? 'invisible' : s.state === 'upcoming' ? 'bg-border' : 'bg-primary')} />
            <span
              className={cn(
                'flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold',
                s.state === 'done' && 'border-primary bg-primary text-primary-foreground',
                s.state === 'current' && 'border-primary bg-primary-soft text-primary',
                s.state === 'upcoming' && 'border-border bg-surface text-muted-foreground',
                s.state === 'out' && 'border-danger bg-danger-soft text-danger',
              )}
              aria-current={s.state === 'current' ? 'step' : undefined}
            >
              {s.state === 'done' ? <Check className="size-4" /> : s.state === 'out' ? <X className="size-4" /> : i + 1}
            </span>
            <span
              className={cn(
                'h-0.5 flex-1',
                i === stages.length - 1 ? 'invisible' : stages[i + 1].state === 'upcoming' ? 'bg-border' : 'bg-primary',
              )}
            />
          </div>
          <span className={cn('text-xs', s.state === 'current' ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
            {s.label}
          </span>
        </li>
      ))}
    </ol>
  )
}
