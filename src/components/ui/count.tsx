import { PopNumber } from '@/components/motion/PopNumber'
import { cn } from '@/lib/utils'

/** Small rounded count used in tabs and navigation. */
export function Count({ value, active, className }: { value: number; active?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-[5px] text-[11px] font-semibold',
        active ? 'bg-primary-soft-2 text-primary-text' : 'bg-surface-3 text-text-2',
        className,
      )}
    >
      <PopNumber value={value} />
    </span>
  )
}
