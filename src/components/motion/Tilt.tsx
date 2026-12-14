import { useRef, type ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** 3D tilt (1): the card leans toward the pointer. Skipped on touch screens and for reduced motion (CSS gates it). */
export function Tilt({ max = 7, className, children, ...props }: { max?: number } & ComponentProps<'div'>) {
  const ref = useRef<HTMLDivElement>(null)
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    el.dataset.idle = 'false'
    el.style.setProperty('--ry', `${(x * max * 2).toFixed(2)}deg`)
    el.style.setProperty('--rx', `${(-y * max * 2).toFixed(2)}deg`)
  }
  const leave = () => {
    const el = ref.current
    if (!el) return
    el.dataset.idle = 'true'
    el.style.setProperty('--ry', '0deg')
    el.style.setProperty('--rx', '0deg')
  }
  return (
    <div ref={ref} data-idle="true" onPointerMove={move} onPointerLeave={leave} className={cn('m-tilt', className)} {...props}>
      {children}
    </div>
  )
}
