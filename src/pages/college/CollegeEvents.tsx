import { CalendarCheck, Check, ExternalLink, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { ResponsiveTable } from '@/components/ResponsiveTable'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useCollegeEvents, usePeople, useReviewEvent } from '@/features/college/api'
import { bucketEvents, type EventBucket } from '@/features/college/queue'
import { ReasonDialog } from '@/features/college/ReasonDialog'
import { useRegistrationStats } from '@/features/organizer/api'
import type { OrinEvent } from '@/lib/database.types'
import { formatDate, relative } from '@/lib/dates'

const TABS: { value: EventBucket; label: string; empty: string }[] = [
  { value: 'approval', label: 'Awaiting approval', empty: 'Nothing to approve. Events organizers submit show up here.' },
  { value: 'live', label: 'Live', empty: 'No live events right now.' },
  { value: 'past', label: 'Past', empty: 'Completed events show up here.' },
]

type Decision = { event: OrinEvent; approve: boolean }

export function CollegeEvents() {
  const [params, setParams] = useSearchParams()
  const tab = (TABS.find((t) => t.value === params.get('tab'))?.value ?? 'approval') as EventBucket
  const events = useCollegeEvents()
  const people = usePeople(events.data?.map((e) => e.created_by))
  const stats = useRegistrationStats(events.data?.map((e) => e.id))
  const review = useReviewEvent()
  const [decision, setDecision] = useState<Decision | null>(null)

  const buckets = bucketEvents(events.data ?? [])
  const registrations = (id: string) => {
    const s = stats.data?.get(id)
    return s ? s.pending + s.approved + s.waitlisted : 0
  }

  return (
    <>
      <PageHeader
        title="Events"
        description="Every event hosted under your college. Organizers' events go live only after you approve them."
      />
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
              {events.data && ` (${buckets[t.value].length})`}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map((t) => (
          <TabsContent key={t.value} value={t.value} className="mt-4">
            <ResponsiveTable
              caption={t.label}
              rows={events.data ? buckets[t.value] : undefined}
              rowKey={(e) => e.id}
              loading={<Skeleton className="h-40 w-full" />}
              empty={<EmptyState icon={CalendarCheck} title={t.empty} />}
              columns={[
                {
                  key: 'title',
                  header: 'Event',
                  cell: (e) => (
                    <span>
                      <span className="block font-medium">{e.title}</span>
                      <span className="block text-xs text-muted-foreground">
                        by {people.data?.get(e.created_by)?.full_name ?? 'organizer'}
                        {t.value === 'approval' && ` · submitted ${relative(e.updated_at)}`}
                      </span>
                    </span>
                  ),
                },
                { key: 'status', header: 'Status', cell: (e) => <StatusBadge status={e.status} /> },
                { key: 'date', header: 'Starts', cell: (e) => formatDate(e.starts_at) },
                {
                  key: 'regs',
                  header: 'Registrations',
                  cell: (e) => (stats.data ? registrations(e.id) : '–'),
                  hideOnMobile: t.value === 'approval',
                },
                {
                  key: 'actions',
                  header: '',
                  className: 'text-right',
                  cell: (e) => (
                    <span className="flex justify-end gap-1">
                      <Button asChild variant="ghost" size="sm">
                        <Link to={`/events/${e.id}`} target="_blank" rel="noopener">
                          <ExternalLink /> Preview
                        </Link>
                      </Button>
                      {t.value === 'approval' ? (
                        <>
                          <Button variant="secondary" size="sm" onClick={() => setDecision({ event: e, approve: false })}>
                            <Undo2 /> Send back
                          </Button>
                          <Button size="sm" onClick={() => setDecision({ event: e, approve: true })}>
                            <Check /> Approve
                          </Button>
                        </>
                      ) : (
                        <Button asChild variant="ghost" size="sm">
                          <Link to={`/organizer/events/${e.id}`}>Open</Link>
                        </Button>
                      )}
                    </span>
                  ),
                },
              ]}
            />
          </TabsContent>
        ))}
      </Tabs>

      <ReasonDialog
        open={decision !== null}
        onOpenChange={(o) => !o && setDecision(null)}
        title={decision?.approve ? `Publish ${decision.event.title}?` : `Send ${decision?.event.title ?? ''} back?`}
        description={
          decision?.approve
            ? 'It goes live on Orin and students can find it and register.'
            : 'It returns to draft so the organizer can make changes and submit again.'
        }
        confirmLabel={decision?.approve ? 'Approve and publish' : 'Send back'}
        required={decision ? !decision.approve : false}
        pending={review.isPending}
        onConfirm={(note) =>
          decision &&
          review.mutate(
            { eventId: decision.event.id, to: decision.approve ? 'published' : 'draft', note },
            { onSuccess: () => setDecision(null) },
          )
        }
      />
    </>
  )
}
