import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Card stack hover (9): up to three overlapping cards that fan out on hover. Pass exactly the cards to stack. */
export function CardStack({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('m-stack relative grid *:col-start-1 *:row-start-1', className)}>{children}</div>
}
