import { X } from 'lucide-react'
import { useRef, type ComponentProps } from 'react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { prefersReducedMotion } from './useReducedMotion'

/** Search input with a clear button (11): the typed text blurs away and then the field empties. */
export function ClearableSearch({ value, onValueChange, className, ...props }: { value: string; onValueChange: (v: string) => void } & Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type'>) {
  const ref = useRef<HTMLInputElement>(null)
  const clear = () => {
    const el = ref.current
    if (!el || prefersReducedMotion()) return onValueChange('')
    el.dataset.dissolving = 'true'
    window.setTimeout(() => {
      onValueChange('')
      delete el.dataset.dissolving
      el.focus()
    }, 200)
  }
  return (
    <div className="relative">
      <Input ref={ref} type="search" value={value} onChange={(e) => onValueChange(e.target.value)} className={cn('pr-9 [&::-webkit-search-cancel-button]:hidden', className)} {...props} />
      {value && (
        <button type="button" aria-label="Clear search" onClick={clear} className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-text-2 outline-none hover:bg-sunken focus-visible:shadow-[0_0_0_3px_var(--ring)]">
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )
}
