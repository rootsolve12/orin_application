import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/** Atlas empty state: ringed illustration, a title, an optional line of help, one next action. */
export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: LucideIcon
  title: string
  body?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border border-dashed border-border-strong bg-surface-muted/60 px-6 py-8 text-center">
      <span className="relative size-[88px]" aria-hidden>
        <svg viewBox="0 0 88 88" className="absolute inset-0 size-full">
          <circle cx="44" cy="44" r="36" fill="var(--primary-soft)" />
          <circle cx="44" cy="44" r="43" fill="none" stroke="var(--border)" strokeDasharray="3 5" />
          <circle cx="76" cy="20" r="5" fill="var(--brand-dot)" />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-primary-text">
          <Icon className="size-8" />
        </span>
      </span>
      <div className="flex max-w-[340px] flex-col gap-1">
        <p className="text-[15px] leading-[22px] font-semibold">{title}</p>
        {body && <p className="text-[13px] text-muted-foreground">{body}</p>}
      </div>
      {action}
    </div>
  )
}
