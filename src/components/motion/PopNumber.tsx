import { cn } from '@/lib/utils'

/** Number pop-in (2): the figure springs in, and again whenever the value changes. */
export function PopNumber({ value, className }: { value: number | string; className?: string }) {
  return (
    <span key={String(value)} className={cn('m-pop tabular-nums', className)}>
      {value}
    </span>
  )
}
