import { useState } from 'react'
import { ChalkboardTeacher } from '@phosphor-icons/react'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/auth/useAuth'
import { useAnswerRequest, useClaimRequest, useMentorRequests } from '@/features/mentors/api'
import { MENTOR_STATUS_LABEL } from '@/features/mentors/status'
import { formatDate } from '@/lib/dates'

/** Mentor requests from students of this college. Pick one up, then answer it. */
export function MentorQueue() {
  const { session } = useAuth()
  const me = session?.user.id
  const requests = useMentorRequests()
  const claim = useClaimRequest()
  const answer = useAnswerRequest()
  const [drafts, setDrafts] = useState<Record<string, string>>({})

  const rows = (requests.data ?? []).filter((r) => r.status !== 'closed')
  const waiting = rows.filter((r) => r.status === 'open').length

  return (
    <div className="grid gap-6">
      <PageHeader title="Mentor queue" description="Questions from students at your college. Pick one up, then answer it." />
      <Card className="p-5">
        <p className="text-sm text-muted-foreground">Waiting for a mentor</p>
        <p className="mt-1 text-4xl font-semibold tracking-tight">{requests.data ? waiting : '–'}</p>
      </Card>
      {requests.isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : rows.length === 0 ? (
        <EmptyState icon={ChalkboardTeacher} title="No open requests" body="When a student asks for a mentor, it shows up here." />
      ) : (
        rows.map((r) => {
          const mine = r.mentor_id === me
          const draft = drafts[r.id] ?? ''
          return (
            <Card key={r.id} className="grid gap-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{r.topic}</p>
                  <p className="text-xs text-muted-foreground">
                    {r.requester} · {formatDate(r.created_at)}
                  </p>
                </div>
                <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary-text">{MENTOR_STATUS_LABEL[r.status]}</span>
              </div>
              <p className="text-sm whitespace-pre-wrap text-text-2">{r.message}</p>
              {r.status === 'open' && (
                <div>
                  <Button size="sm" disabled={claim.isPending} onClick={() => claim.mutate(r.id)}>
                    Pick this up
                  </Button>
                </div>
              )}
              {r.status === 'claimed' && mine && (
                <div className="grid gap-2">
                  <Textarea
                    aria-label={`Answer for ${r.topic}`}
                    rows={3}
                    maxLength={4000}
                    value={draft}
                    onChange={(e) => setDrafts((d) => ({ ...d, [r.id]: e.target.value }))}
                    placeholder="Write your answer"
                  />
                  <div>
                    <Button
                      size="sm"
                      disabled={answer.isPending || draft.trim().length < 2}
                      onClick={() => answer.mutate({ id: r.id, answer: draft }, { onSuccess: () => setDrafts((d) => ({ ...d, [r.id]: '' })) })}
                    >
                      Send answer
                    </Button>
                  </div>
                </div>
              )}
              {r.status === 'claimed' && !mine && <p className="text-xs text-muted-foreground">Another mentor has this one.</p>}
              {r.answer && <p className="rounded-lg bg-surface-muted p-3 text-sm whitespace-pre-wrap">{r.answer}</p>}
            </Card>
          )
        })
      )}
    </div>
  )
}
