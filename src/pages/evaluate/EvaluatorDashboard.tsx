import { ClipboardCheck } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useMyJudging, useQueue, useRespondInvite } from '@/features/evaluate/api'
import { formatDate } from '@/lib/dates'

function Progress({ eventId }: { eventId: string }) {
  const queue = useQueue(eventId)
  if (!queue.data) return <span className="text-muted-foreground">…</span>
  const mine = queue.data.filter((q) => q.status !== 'conflict')
  const done = mine.filter((q) => q.status === 'done').length
  return (
    <span className="tabular-nums">
      {done} of {mine.length} evaluated
    </span>
  )
}

/** Evaluator home: invitations, assigned events and evaluation history (atlas EVA-01W, EVA-02W, EVA-13W). */
export function EvaluatorDashboard() {
  const mine = useMyJudging()
  const respond = useRespondInvite()
  const invites = (mine.data ?? []).filter((m) => m.status === 'invited')
  const active = (mine.data ?? []).filter((m) => m.status === 'accepted')
  return (
    <div className="grid gap-6">
      <PageHeader overline="Evaluate" title="Evaluator dashboard" description="Review entries blind, score against the rubric and leave feedback teams can use." />
      {mine.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : !mine.data?.length ? (
        <EmptyState icon={ClipboardCheck} title="No evaluator assignments" body="When an organizer invites you to evaluate an event, the invitation shows up here and in your inbox." />
      ) : (
        <>
          {invites.length > 0 && (
            <section className="rounded-lg border bg-card">
              <h2 className="border-b p-4 font-semibold">Invitations</h2>
              {invites.map((i) => (
                <div key={i.event_id} className="flex flex-wrap items-center justify-between gap-3 border-b p-4 last:border-b-0">
                  <div>
                    <p className="font-medium">{i.event.title}</p>
                    <p className="text-[13px] text-muted-foreground">{formatDate(i.event.starts_at)}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="secondary" disabled={respond.isPending} onClick={() => respond.mutate({ event: i.event_id, accept: false })}>
                      Decline
                    </Button>
                    <Button disabled={respond.isPending} onClick={() => respond.mutate({ event: i.event_id, accept: true })}>
                      Accept
                    </Button>
                  </div>
                </div>
              ))}
            </section>
          )}
          <section className="rounded-lg border bg-card">
            <h2 className="border-b p-4 font-semibold">Assigned events</h2>
            {active.length === 0 ? (
              <p className="p-4 text-[13px] text-muted-foreground">Accept an invitation to start evaluating.</p>
            ) : (
              active.map((a) => (
                <Link key={a.event_id} to={`/evaluate/${a.event_id}`} className="flex items-center justify-between gap-3 border-b p-4 text-[13px] last:border-b-0 hover:bg-sunken">
                  <span className="font-medium">{a.event.title}</span>
                  <Progress eventId={a.event_id} />
                </Link>
              ))
            )}
          </section>
        </>
      )}
    </div>
  )
}
