import { CalendarDays, MapPin, Users } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Tilt } from '@/components/motion/Tilt'
import { StatusBadge } from '@/components/StatusBadge'
import { FadeImage } from '@/components/FadeImage'
import { bannerClass } from '@/lib/banner'
import { formatDate } from '@/lib/dates'
import type { OrinEvent } from '@/lib/database.types'
import { cn } from '@/lib/utils'
import { formatFee } from '@/features/payments/money'
import { MODE_LABEL, closingNote, seatsNote } from './registration'

/** Event artwork: the uploaded banner, or the atlas's generative gradient with its ring mark. */
export function EventBanner({
  event,
  className,
  children,
}: {
  event: Pick<OrinEvent, 'banner_url' | 'title' | 'id'>
  className?: string
  children?: ReactNode
}) {
  return (
    <div className={cn('relative overflow-hidden', !event.banner_url && `bn ${bannerClass(event.id)}`, className)}>
      {event.banner_url ? (
        <FadeImage src={event.banner_url} className="absolute inset-0 size-full object-cover" loading="lazy" />
      ) : (
        <span aria-hidden className="absolute -top-8 -right-8 size-44 rounded-full border-2 border-white/30" />
      )}
      {children}
    </div>
  )
}

export function EventCard({
  event,
  collegeName,
  registrations,
  footer,
  corner,
}: {
  event: OrinEvent
  collegeName?: string
  registrations?: number
  footer?: ReactNode
  /** Rendered top-right on the banner, e.g. a save button. */
  corner?: ReactNode
}) {
  const over = [event.category, collegeName].filter(Boolean).join(' · ')
  const notes = [closingNote(event), seatsNote(event.capacity, registrations)].filter(Boolean)
  return (
    <Tilt max={4} className="h-full">
    <article className="group relative flex h-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface transition-shadow hover:shadow-[var(--shadow-2)]">
      <EventBanner event={event} className="h-[84px] w-full">
        <StatusBadge status={event.status} className="absolute top-2.5 left-2.5 z-10 bg-surface/95" />
      </EventBanner>
      {corner && <div className="absolute top-2 right-2 z-10">{corner}</div>}
      <Link
        to={`/events/${event.id}`}
        className="flex flex-1 flex-col gap-1 p-3.5 outline-none after:absolute after:inset-0 focus-visible:after:shadow-[inset_0_0_0_3px_var(--ring)]"
      >
        {over && <p className="truncate text-xs text-muted-foreground">{over}</p>}
        <h3 className="line-clamp-2 text-[15px] leading-[22px] font-semibold group-hover:text-primary-text">{event.title}</h3>
        <dl className="mt-auto flex flex-wrap gap-x-3.5 gap-y-1 pt-1 text-[13px] text-text-2">
          <div className="flex items-center gap-1">
            <CalendarDays className="size-3.5" aria-hidden />
            <dt className="sr-only">Starts</dt>
            <dd>{event.starts_at ? formatDate(event.starts_at).replace(/ \d{4}$/, '') : 'Date TBA'}</dd>
          </div>
          <div className="flex items-center gap-1">
            <MapPin className="size-3.5" aria-hidden />
            <dt className="sr-only">Mode</dt>
            <dd>{MODE_LABEL[event.mode]}</dd>
          </div>
          {registrations !== undefined && (
            <div className="flex items-center gap-1">
              <Users className="size-3.5" aria-hidden />
              <dt className="sr-only">Registrations</dt>
              <dd>{registrations} registered</dd>
            </div>
          )}
        </dl>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-1 text-[13px]">
          <span className="font-medium text-foreground">{event.fee_amount ? formatFee(event.fee_amount) : 'Free'}</span>
          {notes.map((n) => (
            <span key={n} className="rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning">
              {n}
            </span>
          ))}
        </p>
      </Link>
      {footer && <div className="relative z-10 border-t border-divider px-3.5 py-2.5">{footer}</div>}
    </article>
    </Tilt>
  )
}
