import { format } from 'date-fns'
import { BadgeCheck, CalendarX2 } from 'lucide-react'
import { useParams } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { Skeleton, SkeletonCards } from '@/components/ui/skeleton'
import { EventCard } from '@/features/events/EventCard'
import { SaveButton } from '@/features/events/SaveButton'
import { useEventsByIds, useOrganizerProfile } from '@/features/events/api'
import { usePageCrumb } from '@/layouts/crumbs'
import { initials } from '@/lib/avatar'
import type { OrinEvent } from '@/lib/database.types'
import { useAuth } from '@/auth/useAuth'

const LIVE = new Set<OrinEvent['status']>(['published', 'registration_closed', 'in_progress'])
const nf = new Intl.NumberFormat('en-IN')

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-surface p-5">
      <div className="text-[13px] text-text-2">{label}</div>
      <div className="mt-2 text-[28px] leading-none font-semibold tracking-[-0.02em]">{nf.format(value)}</div>
    </div>
  )
}

export function OrganizerProfile() {
  const { userId } = useParams()
  const { session } = useAuth()
  const profile = useOrganizerProfile(userId)
  const p = profile.data
  usePageCrumb(p?.club_name ?? 'Organizer')
  const events = useEventsByIds(p?.event_ids)

  if (profile.isPending) return <Skeleton className="h-64 w-full" />
  if (!p)
    return <EmptyState icon={CalendarX2} title="This organizer has no public profile" body="They may not host public events yet, or the link is wrong." />

  const list = [...(events.data?.values() ?? [])].sort((a, b) => (a.starts_at ?? '').localeCompare(b.starts_at ?? ''))
  const live = list.filter((e) => LIVE.has(e.status))
  const past = list.filter((e) => e.status === 'completed').reverse()
  const place = [p.college_name, p.college_city].filter(Boolean).join(' · ')

  const grid = (items: OrinEvent[]) => (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((e) => (
        <EventCard
          key={e.id}
          event={e}
          collegeName={p.college_name ?? undefined}
          corner={session ? <SaveButton eventId={e.id} title={e.title} /> : undefined}
        />
      ))}
    </div>
  )

  return (
    <div className="grid gap-8">
      <header className="flex flex-wrap items-start gap-5">
        <div className="grid size-[88px] shrink-0 place-items-center rounded-2xl bg-primary text-[32px] font-semibold text-primary-foreground">
          {initials(p.club_name)}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 text-[28px] leading-tight font-semibold tracking-[-0.02em]">
            {p.club_name}
            {p.verified_at && <BadgeCheck className="size-6 text-primary" aria-label="Verified by institution" />}
          </h1>
          <p className="mt-1 text-[15px] text-text-2">
            {[place, p.verified_at && `Verified by institution, ${format(new Date(p.verified_at), 'MMM yyyy')}`].filter(Boolean).join(' · ')}
          </p>
          {p.club_name !== p.full_name && <p className="text-[13px] text-muted-foreground">Led by {p.full_name}</p>}
          {p.categories.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {p.categories.map((c) => (
                <span key={c} className="rounded-md bg-surface-3 px-2 py-0.5 text-[13px] text-text-2">
                  {c}
                </span>
              ))}
            </div>
          )}
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Events hosted" value={p.events_hosted} />
        <Stat label="Participants" value={p.participants} />
        <Stat label="Certificates issued" value={p.certificates_issued} />
      </div>

      <section className="grid gap-4">
        <h2 className="text-xl font-semibold tracking-[-0.01em]">Upcoming and live</h2>
        {events.isPending ? (
          <SkeletonCards count={2} />
        ) : live.length ? (
          grid(live)
        ) : (
          <p className="text-sm text-muted-foreground">Nothing scheduled right now.</p>
        )}
      </section>

      {past.length > 0 && (
        <section className="grid gap-4">
          <h2 className="text-xl font-semibold tracking-[-0.01em]">Past events</h2>
          {grid(past)}
        </section>
      )}
    </div>
  )
}
