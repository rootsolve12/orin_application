import { EyeOff, Flag, ExternalLink, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { SkeletonCards } from '@/components/ui/skeleton'
import { useAllColleges, useEventFlags, usePlatformEvents, useReviewFlag } from '@/features/admin/api'
import { usePeople } from '@/features/college/api'
import { ReasonDialog } from '@/features/college/ReasonDialog'
import { relative } from '@/lib/dates'

type Decision = { flagId: string; unpublish: boolean; title: string }

export function Moderation() {
  const flags = useEventFlags()
  const events = usePlatformEvents()
  const colleges = useAllColleges()
  const people = usePeople(flags.data?.map((f) => f.reporter_id))
  const review = useReviewFlag()
  const [decision, setDecision] = useState<Decision | null>(null)

  const eventById = new Map((events.data ?? []).map((e) => [e.id, e]))
  const collegeName = new Map((colleges.data ?? []).map((c) => [c.id, c.name]))
  const open = (flags.data ?? []).filter((f) => f.status === 'open')
  const closed = (flags.data ?? []).filter((f) => f.status !== 'open').slice(0, 20)

  return (
    <>
      <PageHeader title="Reported events" description="Events people reported. Unpublishing sends an event back to draft for its organizers." />
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Open reports ({flags.data ? open.length : '–'})</h2>
        {flags.data === undefined ? (
          <SkeletonCards count={2} />
        ) : open.length === 0 ? (
          <EmptyState icon={Flag} title="No open reports." />
        ) : (
          open.map((f) => {
            const ev = eventById.get(f.event_id)
            const title = ev?.title ?? 'Event'
            return (
              <Card key={f.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {title} {ev && <StatusBadge status={ev.status} />}
                  </p>
                  {ev && <p className="text-xs text-muted-foreground">{collegeName.get(ev.college_id) ?? ''}</p>}
                  <p className="text-sm whitespace-pre-line">“{f.reason}”</p>
                  <p className="text-xs text-muted-foreground">
                    Reported by {people.data?.get(f.reporter_id)?.full_name ?? 'a member'} {relative(f.created_at)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="sm" variant="ghost">
                    <Link to={`/events/${f.event_id}`} target="_blank" rel="noopener">
                      <ExternalLink /> View
                    </Link>
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setDecision({ flagId: f.id, unpublish: false, title })}>
                    <X /> Dismiss
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => setDecision({ flagId: f.id, unpublish: true, title })}>
                    <EyeOff /> Unpublish
                  </Button>
                </div>
              </Card>
            )
          })
        )}
      </section>

      {closed.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Recently handled</h2>
          <Card className="divide-y divide-border">
            {closed.map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-3 p-4 text-sm">
                <span className="min-w-0 truncate">{eventById.get(f.event_id)?.title ?? 'Event'}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {f.status === 'actioned' ? 'Unpublished' : 'Dismissed'} {f.reviewed_at ? relative(f.reviewed_at) : ''}
                </span>
              </div>
            ))}
          </Card>
        </section>
      )}

      <ReasonDialog
        open={decision !== null}
        onOpenChange={(o) => !o && setDecision(null)}
        title={decision?.unpublish ? `Unpublish ${decision.title}?` : 'Dismiss this report?'}
        description={
          decision?.unpublish
            ? 'It goes back to draft and disappears from Explore. Its organizers can fix it and submit again.'
            : 'The event stays live. The note is saved in the audit log.'
        }
        confirmLabel={decision?.unpublish ? 'Unpublish' : 'Dismiss'}
        danger={decision?.unpublish}
        required={decision?.unpublish}
        pending={review.isPending}
        onConfirm={(note) =>
          decision &&
          review.mutate({ flagId: decision.flagId, unpublish: decision.unpublish, note }, { onSuccess: () => setDecision(null) })
        }
      />
    </>
  )
}
