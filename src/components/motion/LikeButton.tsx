import { Heart } from 'lucide-react'
import { useRef } from 'react'
import { cn } from '@/lib/utils'
import { confetti } from './confetti'

/** Like button (18): the heart springs and throws a few sparks when switched on. */
export function LikeButton({ on, onToggle, label, disabled, className }: { on: boolean; onToggle: () => void; label: string; disabled?: boolean; className?: string }) {
  const ref = useRef<HTMLButtonElement>(null)
  return (
    <button
      ref={ref}
      type="button"
      aria-pressed={on}
      aria-label={label}
      data-on={on}
      disabled={disabled}
      onClick={() => {
        if (!on && ref.current) confetti(ref.current, 8)
        onToggle()
      }}
      className={cn('m-like inline-flex items-center justify-center rounded-full outline-none focus-visible:shadow-[0_0_0_3px_var(--ring)]', on && 'text-danger', className)}
    >
      <Heart className={cn('size-4', on && 'fill-current')} />
    </button>
  )
}
