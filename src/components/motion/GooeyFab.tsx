import { Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { cn } from '@/lib/utils'

type Item = { to: string; label: string; icon: ReactNode }

/**
 * Gooey plus reveal (5): a round plus button that melts out a few round shortcuts. The goo comes from an SVG
 * blur-and-threshold filter on the circles only; labels sit outside the filtered layer so text stays sharp.
 */
export function GooeyFab({ items, className }: { items: Item[]; className?: string }) {
  const [open, setOpen] = useState(false)
  const spots = items.map((_, i) => {
    const a = (Math.PI / 2) * (1 + i / Math.max(1, items.length - 1)) // fan up and to the left
    return { x: Math.round(Math.cos(a) * 84), y: Math.round(-Math.sin(a) * 84) }
  })
  return (
    <div className={cn('fixed right-5 bottom-20 z-30 size-14 lg:bottom-6', className)}>
      <svg width="0" height="0" aria-hidden className="absolute">
        <defs>
          <filter id="m-goo">
            <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="b" />
            <feColorMatrix in="b" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9" />
          </filter>
        </defs>
      </svg>
      <div className="m-goo absolute inset-0" data-open={open} style={{ filter: 'url(#m-goo)' }} aria-hidden>
        {items.map((it, i) => (
          <span key={it.to} className="m-goo-item absolute inset-1 rounded-full bg-primary" style={{ ['--i' as string]: i, ['--x' as string]: `${spots[i].x}px`, ['--y' as string]: `${spots[i].y}px` }} />
        ))}
        <span className="absolute inset-0 rounded-full bg-primary" />
      </div>
      <div className="m-goo absolute inset-0" data-open={open}>
        {items.map((it, i) => (
          <Link
            key={it.to}
            to={it.to}
            aria-label={it.label}
            title={it.label}
            tabIndex={open ? 0 : -1}
            onClick={() => setOpen(false)}
            className="m-goo-item absolute inset-1 grid place-items-center rounded-full text-primary-foreground outline-none focus-visible:shadow-[0_0_0_3px_var(--ring)]"
            style={{ ['--i' as string]: i, ['--x' as string]: `${spots[i].x}px`, ['--y' as string]: `${spots[i].y}px` }}
          >
            {it.icon}
          </Link>
        ))}
        <button type="button" aria-expanded={open} aria-label={open ? 'Close shortcuts' : 'Open shortcuts'} onClick={() => setOpen((o) => !o)} className="absolute inset-0 grid place-items-center rounded-full text-primary-foreground outline-none focus-visible:shadow-[0_0_0_3px_var(--ring)]">
          <Plus className="m-goo-plus size-6" />
        </button>
      </div>
    </div>
  )
}
