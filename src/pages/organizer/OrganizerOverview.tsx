import { NpsCard } from '@/features/nps/NpsCard'
import { ArrowRight, CalendarPlus, Copy, PlusCircle } from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader, StatsBar } from '@/components/PageHeader'
import { ResponsiveTable } from '@/components/ResponsiveTable'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useDuplicate, useMyOrganizedEvents, useRegistrationStats } from '@/features/organizer/api'
import { buildNudges } from '@/features/organizer/nudges'
import { formatDate } from '@/lib/dates'

const LIVE = new Set(['published', 'registration_closed', 'in_progress'])

export function OrganizerOverview() {
  const navigate = useNavigate()
  const events = useMyOrganizedEvents()
  const stats = useRegistrationStats(events.data?.map((e) => e.id))
  const duplicate = useDuplicate()

  const create = (
    <Button asChild>
      <Link to="/organizer/events/new">
        <PlusCircle /> Create event
      </Link>
    </Button>
  )

  const all = events.data ?? []
  const totals = [...(stats.data?.values() ?? [])].reduce(
    (acc, s) => ({ total: acc.total + s.pending + s.approved + s.waitlisted, pending: acc.pending + s.pending }),
    { total: 0, pending: 0 },
  )
  const reviewTarget = all.find((e) => (stats.data?.get(e.id)?.pending ?? 0) > 0)?.id
  const nudges = events.data ? buildNudges(events.data, stats.data) : []

  return (
    <>
      <NpsCard />
      <PageHeader title="Organizer overview" description="Your events, approvals and what needs attention." actions={create} />
      {events.data === undefined ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <>
          <Card className="flex flex-wrap items-center justify-between gap-4 border-primary/30 bg-primary-soft p-6">
            <div>
              <p className="text-sm font-medium text-primary-text">Waiting for your review</p>
              <p className="mt-1 text-5xl font-semibold tracking-tight text-primary-text">{stats.data ? totals.pending : '–'}</p>
              <p className="mt-1 text-sm text-text-2">
                {!stats.data
                  ? 'Counting registrations.'
                  : totals.pending === 0
                    ? 'Nothing is waiting. You are up to date.'
                    : 'registrations are waiting for you to approve, waitlist or decline.'}
              </p>
            </div>
            {reviewTarget && (
              <Button asChild>
                <Link to={`/organizer/events/${reviewTarget}`}>
                  Review now <ArrowRight />
                </Link>
              </Button>
            )}
          </Card>
          <StatsBar
            stats={[
              { label: 'Live events', value: all.filter((e) => LIVE.has(e.status)).length },
              { label: 'Registrations', value: stats.data ? totals.total : '–' },
              { label: 'Drafts', value: all.filter((e) => e.status === 'draft').length },
            ]}
          />
        </>
      )}

      {nudges.length > 0 && (
        <Card className="p-2">
          <h2 className="px-3 pt-2 pb-1 text-sm font-semibold">Needs your attention</h2>
          <ul>
            {nudges.slice(0, 6).map((n) => (
              <li key={n.key}>
                <Link to={n.to} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm hover:bg-surface-muted">
                  <span className="flex items-center gap-2">
                    <span className={`size-2 shrink-0 rounded-full ${n.tone === 'action' ? 'bg-primary' : 'bg-muted-foreground'}`} />
                    {n.text}
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Your events</h2>
        <ResponsiveTable
          caption="Your events"
          rows={events.data}
          rowKey={(e) => e.id}
          loading={<Skeleton className="h-40 w-full" />}
          empty={
            <EmptyState
              icon={CalendarPlus}
              title="You haven’t created an event yet. Start with a draft; nothing goes live until it’s approved."
              action={create}
            />
          }
          columns={[
            {
              key: 'title',
              header: 'Event',
              cell: (e) => (
                <Link to={`/organizer/events/${e.id}`} className="font-medium hover:text-primary">
                  {e.title}
                </Link>
              ),
            },
            { key: 'status', header: 'Status', cell: (e) => <StatusBadge status={e.status} /> },
            { key: 'date', header: 'Starts', cell: (e) => formatDate(e.starts_at) },
            {
              key: 'regs',
              header: 'Registrations',
              cell: (e) => {
                const s = stats.data?.get(e.id)
                return s ? `${s.pending + s.approved + s.waitlisted}${s.pending ? ` (${s.pending} to review)` : ''}` : '0'
              },
            },
            {
              key: 'actions',
              header: '',
              className: 'text-right',
              hideOnMobile: true,
              cell: (e) => (
                <div className="flex justify-end gap-1">
                  <Button size="sm" variant="ghost" asChild>
                    <Link to={`/organizer/events/${e.id}`}>Manage</Link>
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Duplicate ${e.title}`}
                    disabled={duplicate.isPending}
                    onClick={() =>
                      duplicate.mutate(e.id, { onSuccess: (copy) => navigate(`/organizer/events/${copy.id}/edit`) })
                    }
                  >
                    <Copy />
                  </Button>
                </div>
              ),
            },
          ]}
        />
      </section>
    </>
  )
}
