import { Lightbulb, MessageSquareText } from 'lucide-react'
import type { RoundFeedback } from '@/lib/database.types'
import { cn } from '@/lib/utils'

const OUTCOME = { advanced: 'Advanced', eliminated: 'Not advancing', pending: 'Pending' } as const

/** Scores and written feedback for one decided round (atlas STU-45W). Judges are anonymous. */
export function FeedbackView({ round }: { round: RoundFeedback }) {
  const advanced = round.outcome === 'advanced'
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="grid gap-6">
        <section className="rounded-[var(--radius-card)] border border-border bg-surface p-5">
          <p className="text-[11px] font-semibold tracking-[0.08em] text-text-2 uppercase">{round.round_name}</p>
          {round.average !== null ? (
            <p className="mt-2 flex items-baseline gap-2">
              <span className="text-[40px] leading-none font-semibold tracking-[-0.02em]">{round.average}</span>
              {round.max && <span className="text-text-2">/ {round.max}</span>}
              {round.rank && round.of > 1 && <span className="text-text-2">· Rank {round.rank} of {round.of}</span>}
            </p>
          ) : (
            <p className="mt-2 text-text-2">Not scored</p>
          )}
          <p className={cn('mt-3 rounded-lg px-3 py-2 text-sm font-medium', advanced ? 'bg-success-soft text-success' : 'bg-surface-3 text-text-2')}>{OUTCOME[round.outcome]}</p>
          {round.judges > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">
              Average of {round.judges} {round.judges === 1 ? 'evaluator' : 'evaluators'}
            </p>
          )}
        </section>
        {round.criteria.length > 0 && (
          <section className="rounded-[var(--radius-card)] border border-border bg-surface p-5">
            <h3 className="mb-4 font-semibold">By criterion</h3>
            <ul className="grid gap-4">
              {round.criteria.map((c) => {
                const pct = c.average !== null && c.max ? Math.min(100, (c.average / c.max) * 100) : 0
                return (
                  <li key={c.name}>
                    <div className="flex justify-between text-sm">
                      <span>{c.name}</span>
                      <span className="font-semibold">{c.average ?? '–'} / {c.max}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-3">
                      <div className={cn('h-full rounded-full', pct >= 80 ? 'bg-success' : pct >= 60 ? 'bg-primary' : 'bg-warning')} style={{ width: `${pct}%` }} />
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>
      <section className="rounded-[var(--radius-card)] border border-border bg-surface">
        <div className="flex items-center justify-between px-5 py-4">
          <h3 className="font-semibold">Written feedback</h3>
          <span className="text-xs text-muted-foreground">Evaluator names are hidden</span>
        </div>
        {round.comments.length ? (
          <ul className="divide-y divide-border border-t border-border">
            {round.comments.map((c) => (
              <li key={c.label} className="flex gap-3 px-5 py-4">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-warning-soft text-warning">
                  <Lightbulb className="size-4" aria-hidden />
                </span>
                <div>
                  <div className="text-sm font-semibold">{c.label}</div>
                  <p className="mt-0.5 text-[14px] whitespace-pre-line">{c.comment}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-2 border-t border-border px-5 py-6 text-sm text-muted-foreground">
            <MessageSquareText className="size-4" aria-hidden /> The evaluators didn’t leave written comments for this round.
          </p>
        )}
      </section>
    </div>
  )
}
