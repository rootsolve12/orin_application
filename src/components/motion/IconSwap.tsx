import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Icon swap (6): two icons share one spot and trade places with a twist, for example copy to check or sun to moon. */
export function IconSwap({ on, from, to, className }: { on: boolean; from: ReactNode; to: ReactNode; className?: string }) {
  return (
    <span className={cn('m-icon-swap', className)} aria-hidden>
      <span data-hidden={on} style={on ? { opacity: 0 } : undefined}>{from}</span>
      <span data-hidden={!on} style={!on ? { opacity: 0 } : undefined}>{to}</span>
    </span>
  )
}
