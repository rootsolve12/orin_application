import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { SkeletonCards } from '@/components/ui/skeleton'
import type { OrinEvent } from '@/lib/database.types'
import { EventCard } from './EventCard'
import { useColleges, useRegistrationCounts } from './api'

/** A list of event cards with its three states: loading, empty, populated. */
export function EventGrid({
  events,
  empty,
  footer,
}: {
  events: OrinEvent[] | undefined
  empty: { icon: LucideIcon; title: string; action?: ReactNode }
  footer?: (event: OrinEvent) => ReactNode
}) {
  const colleges = useColleges()
  const counts = useRegistrationCounts(events?.map((e) => e.id))

  if (events === undefined) return <SkeletonCards count={6} />
  if (events.length === 0) return <EmptyState {...empty} />
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {events.map((event) => (
        <EventCard
          key={event.id}
          event={event}
          collegeName={colleges.data?.get(event.college_id)?.name}
          registrations={counts.data ? (counts.data.get(event.id) ?? 0) : undefined}
          footer={footer?.(event)}
        />
      ))}
    </div>
  )
}
