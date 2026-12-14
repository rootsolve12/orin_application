import { Check, ClipboardCheck, X } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { SkeletonCards } from '@/components/ui/skeleton'
import { useOrganizerRequestQueue, usePeople, useReviewOrganizerRequest } from '@/features/college/api'
import { splitQueue } from '@/features/college/queue'
import { ReasonDialog } from '@/features/college/ReasonDialog'
import { Avatar } from '@/features/profile/Avatar'
import { RequestStatus } from '@/features/requests/RequestStatus'
import { relative } from '@/lib/dates'

type Decision = { requestId: string; approve: boolean; name: string }

export function OrganizerRequests() {
  const requests = useOrganizerRequestQueue()
  const people = usePeople(requests.data?.map((r) => r.user_id))
  const review = useReviewOrganizerRequest()
  const [decision, setDecision] = useState<Decision | null>(null)

  const { pending, reviewed } = splitQueue(requests.data ?? [])
  const nameOf = (id: string) => people.data?.get(id)?.full_name ?? 'Student'

  return (
    <>
      <PageHeader
        title="Organizer requests"
        description="Clubs and departments asking to host events under your college. Approving lets them create events, which still come to you for approval before going live."
      />

      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Waiting for you ({requests.data ? pending.length : '–'})</h2>
        {requests.data === undefined ? (
          <SkeletonCards count={2} />
        ) : pending.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="No requests waiting. New ones show up here and in your notifications." />
        ) : (
          pending.map((r) => {
            const person = people.data?.get(r.user_id)
            return (
              <Card key={r.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start">
                <Avatar name={nameOf(r.user_id)} url={person?.avatar_url} className="size-10" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {nameOf(r.user_id)} <span className="text-muted-foreground">for</span> {r.club_name}
                  </p>
                  {person?.headline && <p className="text-xs text-muted-foreground">{person.headline}</p>}
                  {r.reason && <p className="mt-2 text-sm whitespace-pre-line">{r.reason}</p>}
                  <p className="mt-2 text-xs text-muted-foreground">Asked {relative(r.created_at)}</p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setDecision({ requestId: r.id, approve: false, name: nameOf(r.user_id) })}
                  >
                    <X /> Decline
                  </Button>
                  <Button size="sm" onClick={() => setDecision({ requestId: r.id, approve: true, name: nameOf(r.user_id) })}>
                    <Check /> Approve
                  </Button>
                </div>
              </Card>
            )
          })
        )}
      </section>

      {reviewed.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Reviewed</h2>
          <Card className="divide-y divide-border">
            {reviewed.map((r) => (
              <div key={r.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm">
                  <span className="font-medium">{nameOf(r.user_id)}</span> for {r.club_name}
                </p>
                <RequestStatus status={r.status} createdAt={r.reviewed_at ?? r.created_at} note={r.review_note} />
              </div>
            ))}
          </Card>
        </section>
      )}

      <ReasonDialog
        open={decision !== null}
        onOpenChange={(o) => !o && setDecision(null)}
        title={decision?.approve ? `Approve ${decision.name}?` : `Decline ${decision?.name ?? ''}?`}
        description={
          decision?.approve
            ? 'They become an organizer at your college and can start creating events.'
            : 'They will be told the request was not approved, with your reason.'
        }
        confirmLabel={decision?.approve ? 'Approve' : 'Decline'}
        danger={decision ? !decision.approve : false}
        required={decision ? !decision.approve : false}
        pending={review.isPending}
        onConfirm={(note) => {
          if (!decision) return
          review.mutate({ requestId: decision.requestId, approve: decision.approve, note }, { onSuccess: () => setDecision(null) })
        }}
      />
    </>
  )
}
