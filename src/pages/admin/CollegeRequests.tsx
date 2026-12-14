import { Building2, Check, ExternalLink, X } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { SkeletonCards } from '@/components/ui/skeleton'
import { useCollegeAdminRequestQueue, useReviewCollegeAdminRequest } from '@/features/admin/api'
import { safeHttpUrl } from '@/features/admin/audit'
import { usePeople } from '@/features/college/api'
import { splitQueue } from '@/features/college/queue'
import { ReasonDialog } from '@/features/college/ReasonDialog'
import { Avatar } from '@/features/profile/Avatar'
import { RequestStatus } from '@/features/requests/RequestStatus'
import { relative } from '@/lib/dates'

type Decision = { requestId: string; approve: boolean; name: string; college: string; isNew: boolean }

export function CollegeRequests() {
  const requests = useCollegeAdminRequestQueue()
  const people = usePeople(requests.data?.map((r) => r.user_id))
  const review = useReviewCollegeAdminRequest()
  const [decision, setDecision] = useState<Decision | null>(null)

  const { pending, reviewed } = splitQueue(requests.data ?? [])
  const nameOf = (id: string) => people.data?.get(id)?.full_name ?? 'Applicant'

  return (
    <>
      <PageHeader
        title="College admin requests"
        description="Staff asking to represent a college on Orin. Approving a request for a college that is not on Orin yet creates it."
      />
      <section className="space-y-3">
        <h2 className="text-sm font-semibold">Waiting for you ({requests.data ? pending.length : '–'})</h2>
        {requests.data === undefined ? (
          <SkeletonCards count={2} />
        ) : pending.length === 0 ? (
          <EmptyState icon={Building2} title="No college admin requests waiting." />
        ) : (
          pending.map((r) => {
            const proof = safeHttpUrl(r.proof_url)
            const base = { requestId: r.id, name: nameOf(r.user_id), college: r.college_name, isNew: r.college_id === null }
            return (
              <Card key={r.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start">
                <Avatar name={nameOf(r.user_id)} url={people.data?.get(r.user_id)?.avatar_url} className="size-10" />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-medium">
                    {nameOf(r.user_id)}, {r.designation}
                  </p>
                  <p className="text-sm">
                    {r.college_name}
                    {r.college_city && <span className="text-muted-foreground">, {r.college_city}</span>}
                    {r.college_id === null && (
                      <span className="ml-2 rounded-full bg-primary-soft px-2 py-0.5 text-xs text-primary">New college</span>
                    )}
                  </p>
                  {proof && (
                    <a href={proof} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
                      <ExternalLink className="size-3" /> View proof
                    </a>
                  )}
                  <p className="text-xs text-muted-foreground">Asked {relative(r.created_at)}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setDecision({ ...base, approve: false })}>
                    <X /> Decline
                  </Button>
                  <Button size="sm" onClick={() => setDecision({ ...base, approve: true })}>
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
                  <span className="font-medium">{nameOf(r.user_id)}</span> for {r.college_name}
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
            ? `They become the admin for ${decision.college}${decision.isNew ? ', which is added to Orin now' : ''}.`
            : 'They will be told the request was not approved, with your reason.'
        }
        confirmLabel={decision?.approve ? 'Approve' : 'Decline'}
        danger={decision ? !decision.approve : false}
        required={decision ? !decision.approve : false}
        pending={review.isPending}
        onConfirm={(note) =>
          decision &&
          review.mutate({ requestId: decision.requestId, approve: decision.approve, note }, { onSuccess: () => setDecision(null) })
        }
      />
    </>
  )
}
