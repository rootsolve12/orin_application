import { cn } from '@/lib/utils'

/** The Orin mark: an open ring with a teal dot. */
export function OrinMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-6 shrink-0', className)} aria-hidden>
      <circle cx="16" cy="16" r="11" fill="none" stroke="var(--primary)" strokeWidth="4.2" />
      <circle cx="25.2" cy="7.2" r="4.4" fill="var(--brand-dot)" stroke="var(--surface)" strokeWidth="2" />
    </svg>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-foreground', className)}>
      <OrinMark className="size-[23px]" />
      <span className="text-[18px] leading-none font-[650] tracking-[-.04em]">orin</span>
      <span className="sr-only">Orin</span>
    </span>
  )
}
