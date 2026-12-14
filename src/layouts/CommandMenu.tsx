import { MagnifyingGlass } from '@phosphor-icons/react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { cn } from '@/lib/utils'
import type { NavSection } from './nav'

type Entry = { key: string; label: string; hint?: string; to: string; icon?: NavSection['items'][number]['icon'] }

const norm = (s: string) => s.toLowerCase()

/** ⌘K / Ctrl+K: jump to any page in this area, or search events, from the keyboard. */
export function CommandMenu({ open, onOpenChange, sections }: { open: boolean; onOpenChange: (open: boolean) => void; sections: NavSection[] }) {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)

  const entries = useMemo<Entry[]>(() => {
    const seen = new Set<string>()
    const pages = sections
      .flatMap((s) => s.items.flatMap((i) => [
        { key: i.to, label: i.label, hint: s.title, to: i.to, icon: i.icon },
        ...(i.tabs ?? []).map((t) => ({ key: t.to, label: t.label, hint: i.label, to: t.to, icon: t.icon ?? i.icon })),
      ]))
      .filter((p) => !seen.has(p.key) && Boolean(seen.add(p.key)))
    const term = norm(q.trim())
    const matched = term ? pages.filter((p) => norm(p.label).includes(term) || norm(p.hint ?? '').includes(term)) : pages
    const search: Entry[] = term ? [{ key: 'search', label: `Search events for “${q.trim()}”`, hint: 'Find events', to: `/explore/search?q=${encodeURIComponent(q.trim())}` }] : []
    return [...matched, ...search]
  }, [q, sections])

  useEffect(() => {
    listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const go = (e: Entry | undefined) => {
    if (!e) return
    setQ('')
    setActive(0)
    onOpenChange(false)
    navigate(e.to, { viewTransition: true })
  }

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setQ('')
          setActive(0)
        }
        onOpenChange(next)
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <DialogPrimitive.Content
          aria-label="Command menu"
          className="fixed top-[14vh] left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface shadow-xl focus:outline-none"
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setActive((a) => Math.min(a + 1, entries.length - 1))
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              setActive((a) => Math.max(a - 1, 0))
            } else if (e.key === 'Enter') {
              e.preventDefault()
              go(entries[active])
            }
          }}
        >
          <DialogPrimitive.Title className="sr-only">Command menu</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Type to find a page or search events. Use the arrow keys and Enter.</DialogPrimitive.Description>
          <div className="flex items-center gap-2.5 border-b border-border px-4">
            <MagnifyingGlass className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <input
              autoFocus
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setActive(0)
              }}
              placeholder="Go to a page or search events"
              aria-label="Command"
              className="h-12 min-w-0 flex-1 bg-transparent text-[14.5px] outline-none placeholder:text-muted-foreground"
            />
            <kbd className="rounded border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">Esc</kbd>
          </div>
          <ul ref={listRef} role="listbox" className="max-h-[50vh] overflow-y-auto p-1.5">
            {entries.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nothing matches.</li>}
            {entries.map((e, i) => (
              <li key={e.key} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseMove={() => setActive(i)}
                  onClick={() => go(e)}
                  className={cn('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-[13.5px]', i === active ? 'bg-primary-soft text-primary-text' : 'text-foreground')}
                >
                  {e.icon ? <e.icon weight="duotone" className="size-[18px] shrink-0" aria-hidden /> : <MagnifyingGlass className="size-[18px] shrink-0" aria-hidden />}
                  <span className="min-w-0 flex-1 truncate font-medium">{e.label}</span>
                  {e.hint && <span className="shrink-0 text-xs text-muted-foreground">{e.hint}</span>}
                </button>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-4 border-t border-border bg-surface-muted px-4 py-2 text-xs text-muted-foreground">
            <span>
              <kbd className="font-mono">↑↓</kbd> move
            </span>
            <span>
              <kbd className="font-mono">↵</kbd> open
            </span>
            <span>
              <kbd className="font-mono">Esc</kbd> close
            </span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
