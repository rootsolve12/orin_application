import { cn } from '@/lib/utils'

/** Success check (7): a ring and a tick that draw themselves. */
export function SuccessCheck({ className, size = 40 }: { className?: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" role="img" aria-label="Done" className={cn('m-check text-success', className)}>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" transform="rotate(-90 12 12)" />
      <path d="M7.5 12.5l3 3 6-6.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
