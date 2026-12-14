import { Check } from 'lucide-react'
import { Fragment } from 'react'
import { cn } from '@/lib/utils'

/** Atlas horizontal stepper: done steps get a check, the current one is filled. */
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex items-center gap-3" aria-label="Progress">
      {steps.map((label, i) => {
        const state = i < current ? 'done' : i === current ? 'current' : 'todo'
        return (
          <Fragment key={label}>
            {i > 0 && <li aria-hidden className={cn('h-0.5 min-w-6 flex-1 rounded-full', i <= current ? 'bg-success' : 'bg-border')} />}
            <li className="flex shrink-0 items-center gap-2.5" aria-current={state === 'current' ? 'step' : undefined}>
              <span
                className={cn(
                  'flex size-6 items-center justify-center rounded-full text-xs font-semibold',
                  state === 'done' && 'bg-success text-white',
                  state === 'current' && 'bg-primary text-primary-foreground',
                  state === 'todo' && 'bg-surface-3 text-text-2',
                )}
              >
                {state === 'done' ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
              </span>
              <span className={cn('hidden text-[13.5px] sm:inline', state === 'current' ? 'font-semibold' : 'text-text-2')}>{label}</span>
            </li>
          </Fragment>
        )
      })}
    </ol>
  )
}
