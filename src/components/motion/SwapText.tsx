import { cn } from '@/lib/utils'

/** Text state swap (3): when the label changes the new text slides up and sharpens in, for example Save to Saved. */
export function SwapText({ children, className }: { children: string; className?: string }) {
  return (
    <span key={children} className={cn('m-swap-in', className)}>
      {children}
    </span>
  )
}
