import { Check, Trophy, X } from 'lucide-react'
import { useState } from 'react'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { KIND_LABEL, useCollegeAchievements, useReviewAchievement } from '@/features/achievements/api'
import { usePeople } from '@/features/college/api'
import { ReasonDialog } from '@/features/college/ReasonDialog'
import { formatDate, relative } from '@/lib/dates'

type Decision = { id: string; approve: boolean; title: string }

/** Students' achievements waiting for the college to check them. */
export function CollegeAchievements() {
  const all = useCollegeAchievements()
  const people = usePeople(all.data?.map((a) => a.user_id))
  const review = useReviewAchievement()
  const [decision, setDecision] = useState<Decision | null>(null)
  const pending = all.data?.filter((a) => a.status === 'pending') ?? []
  const done = all.data?.filter((a) => a.status !== 'pending') ?? []
  const nameOf = (id: string) => people.data?.get(id)?.full_name || 'Student'

  return (
    <div className="grid max-w-3xl gap-5">
      <PageHeader overline="Institution" title="Achievements" description="Check what your students claim, using the proof they link. Verified achievements are marked as such for the student." />
      <section className="grid gap-3">
        <h2 className="text-sm font-semibold">Waiting for you ({all.data ? pending.length : '–'})</h2>
        {all.isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : pending.length === 0 ? (
          <EmptyState icon={Trophy} title="Nothing to check right now" />
        ) : (
          pending.map((a) => (
            <Card key={a.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{a.title}</p>
                <p className="text-sm text-muted-foreground">
                  {nameOf(a.user_id)} · {[KIND_LABEL[a.kind], a.issuer, a.achieved_on ? formatDate(a.achieved_on) : null].filter(Boolean).join(' · ')}
                </p>
                {a.details && <p className="mt-1 text-sm whitespace-pre-line">{a.details}</p>}
                {a.link && (
                  <a href={a.link} target="_blank" rel="noopener noreferrer" className="mt-1 inline-block text-sm font-medium text-primary-text hover:underline">
                    Open proof
                  </a>
                )}
                <p className="mt-1 text-xs text-muted-foreground">Added {relative(a.created_at)}</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setDecision({ id: a.id, approve: false, title: a.title })}>
                  <X /> Decline
                </Button>
                <Button size="sm" onClick={() => setDecision({ id: a.id, approve: true, title: a.title })}>
                  <Check /> Verify
                </Button>
              </div>
            </Card>
          ))
        )}
      </section>
      {done.length > 0 && (
        <section className="grid gap-2">
          <h2 className="text-sm font-semibold">Reviewed</h2>
          <ul className="divide-y divide-border rounded-lg border bg-card text-sm">
            {done.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <span className="min-w-0">
                  <span className="font-medium">{a.title}</span> <span className="text-muted-foreground">· {nameOf(a.user_id)}</span>
                </span>
                <span className={a.status === 'verified' ? 'text-success' : 'text-danger'}>{a.status === 'verified' ? 'Verified' : 'Declined'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <ReasonDialog
        open={decision !== null}
        onOpenChange={(o) => !o && setDecision(null)}
        title={decision?.approve ? `Verify “${decision.title}”?` : `Decline “${decision?.title ?? ''}”?`}
        description={decision?.approve ? 'The student is told it is verified.' : 'The student sees your reason.'}
        confirmLabel={decision?.approve ? 'Verify' : 'Decline'}
        danger={!decision?.approve}
        required={!decision?.approve}
        pending={review.isPending}
        onConfirm={(note) => review.mutate({ id: decision!.id, approve: decision!.approve, note }, { onSuccess: () => setDecision(null) })}
      />
    </div>
  )
}
