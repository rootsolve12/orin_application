import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** Reveal (12): content eases up into place once it has loaded. Give `delay` in ms to stagger siblings. */
export function Reveal({ delay = 0, className, style, ...props }: { delay?: number } & ComponentProps<'div'>) {
  return <div className={cn('m-reveal', className)} style={{ ...style, ['--m-delay' as string]: `${delay}ms` }} {...props} />
}
