import { NpsCard } from '@/features/nps/NpsCard'
import { ArrowRight, CalendarCheck, ClipboardCheck } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader, StatsBar } from '@/components/PageHeader'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useCollege, useCollegeEvents, useCollegeOrganizers, useOrganizerRequestQueue } from '@/features/college/api'
import { bucketEvents, splitQueue } from '@/features/college/queue'
import { useRegistrationStats } from '@/features/organizer/api'
import { formatDate, relative } from '@/lib/dates'

export function CollegeDashboard() {
  const college = useCollege()
  const events = useCollegeEvents()
  const organizers = useCollegeOrganizers()
  const requests = useOrganizerRequestQueue()
  const stats = useRegistrationStats(events.data?.map((e) => e.id))

  const buckets = bucketEvents(events.data ?? [])
  const pendingRequests = splitQueue(requests.data ?? []).pending
  const totalRegistrations = [...(stats.data?.values() ?? [])].reduce((n, s) => n + s.pending + s.approved + s.waitlisted, 0)
  const loading = events.data === undefined || organizers.data === undefined || requests.data === undefined

  return (
    <>
      <NpsCard />
      <PageHeader
        title={college.data?.name ?? 'College dashboard'}
        description="Events hosted at your college, the people running them, and what is waiting for you."
      />
      {loading ? (
        <Skeleton className="h-24 w-full" />
      ) : (
        <StatsBar
          stats={[
            { label: 'Live events', value: buckets.live.length },
            { label: 'Awaiting approval', value: buckets.approval.length },
            { label: 'Organizers', value: organizers.data?.length ?? 0 },
            { label: 'Registrations', value: stats.data || !events.data?.length ? totalRegistrations : '–' },
          ]}
        />
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <QueueCard
          title="Events to approve"
          to="/college/events?tab=approval"
          icon={CalendarCheck}
          empty="No events waiting for approval."
          loading={events.data === undefined}
          items={buckets.approval.slice(0, 5).map((e) => ({
            id: e.id,
            primary: e.title,
            secondary: `Starts ${formatDate(e.starts_at)} · submitted ${relative(e.updated_at)}`,
          }))}
          more={buckets.approval.length - 5}
        />
        <QueueCard
          title="Organizer requests"
          to="/college/requests"
          icon={ClipboardCheck}
          empty="No organizer requests waiting."
          loading={requests.data === undefined}
          items={pendingRequests.slice(0, 5).map((r) => ({
            id: r.id,
            primary: r.club_name,
            secondary: `Asked ${relative(r.created_at)}`,
          }))}
          more={pendingRequests.length - 5}
        />
      </div>
    </>
  )
}

function QueueCard({
  title,
  to,
  icon: Icon,
  empty,
  loading,
  items,
  more,
}: {
  title: string
  to: string
  icon: typeof CalendarCheck
  empty: string
  loading: boolean
  items: { id: string; primary: string; secondary: string }[]
  more: number
}) {
  return (
    <Card className="p-2">
      <div className="flex items-center justify-between px-3 pt-2 pb-1">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Icon className="size-4 text-primary" /> {title}
        </h2>
        <Link to={to} className="flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          Open <ArrowRight className="size-3" />
        </Link>
      </div>
      {loading ? (
        <Skeleton className="m-3 h-16" />
      ) : items.length === 0 ? (
        <p className="px-3 py-4 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul>
          {items.map((i) => (
            <li key={i.id}>
              <Link to={to} className="block rounded-lg px-3 py-2 hover:bg-surface-muted">
                <span className="block text-sm font-medium">{i.primary}</span>
                <span className="block text-xs text-muted-foreground">{i.secondary}</span>
              </Link>
            </li>
          ))}
          {more > 0 && <li className="px-3 py-2 text-xs text-muted-foreground">and {more} more</li>}
        </ul>
      )}
    </Card>
  )
}
