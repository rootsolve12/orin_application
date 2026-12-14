import { cn } from '@/lib/utils'

/** Atlas segmented control. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
  className,
}: {
  value: T
  onChange: (value: T) => void
  options: { value: T; label: string }[]
  label: string
  className?: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('inline-flex gap-0.5 rounded-lg bg-surface-3 p-[3px]', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'inline-flex h-7 items-center rounded-md px-3 text-[13px] font-medium whitespace-nowrap text-text-2 outline-none focus-visible:shadow-[0_0_0_3px_var(--ring)]',
            value === o.value && 'bg-surface text-foreground shadow-[var(--shadow-1)]',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
