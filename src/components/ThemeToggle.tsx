import { Monitor, Moon, Sun } from 'lucide-react'
import { useState } from 'react'
import { setThemePreference, themePreference, type ThemePreference } from '@/lib/theme'
import { cn } from '@/lib/utils'

const OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'system', label: 'Match device', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
]

/** Three-way appearance switch. The choice is saved in this browser and used by every role. */
export function ThemeToggle({ className }: { className?: string }) {
  const [pref, setPref] = useState<ThemePreference>(themePreference)
  return (
    <div role="radiogroup" aria-label="Appearance" className={cn('inline-flex rounded-lg border border-border bg-surface-muted p-0.5', className)}>
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={pref === value}
          aria-label={label}
          title={label}
          onClick={() => {
            setPref(value)
            setThemePreference(value)
          }}
          className={cn(
            'inline-flex size-7 items-center justify-center rounded-md text-muted-foreground outline-none focus-visible:shadow-[0_0_0_3px_var(--ring)]',
            pref === value && 'bg-surface text-foreground shadow-[var(--shadow-1)]',
          )}
        >
          <Icon className="size-4" aria-hidden />
        </button>
      ))}
    </div>
  )
}
