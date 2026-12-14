import { CheckCircle2, Circle, Lock, Send } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { useProjectFiles, useSubmitProject, useVersions } from '@/features/projects/api'
import { useProjectContext } from '@/features/projects/context'
import { readiness } from '@/features/projects/versions'
import { roundState } from '@/features/events/rounds'
import { formatDateTime } from '@/lib/dates'
import { cn } from '@/lib/utils'

/** Final review and submission (atlas STU-43W). The latest submission before the deadline is judged. */
export function ProjectSubmission() {
  const { project, event, rounds, registration } = useProjectContext()
  const files = useProjectFiles(project.id)
  const versions = useVersions(project.id)
  const submit = useSubmitProject(project.id)
  const [confirm, setConfirm] = useState<string | null>(null)
  const checklist = readiness(project, files.data?.length ?? 0)

  if (!event)
    return (
      <EmptyState
        icon={Lock}
        title="This project isn’t linked to an event"
        body="Create it with a team to link it to that team’s event. Then you can submit to its rounds from here."
        action={
          <Button asChild variant="secondary">
            <Link to="/teams">Open your teams</Link>
          </Button>
        }
      />
    )

  const approved = registration?.status === 'approved'
  const target = rounds.find((r) => r.id === confirm)
  const submittedTo = new Set(versions.data?.flatMap((v) => (v.submitted_round_id ? [v.submitted_round_id] : [])))

  return (
    <div className="grid max-w-3xl gap-6">
      {!approved && <p className="rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning">You need an approved registration for {event.title} before you can submit.</p>}
      <Card>
        <CardHeader>
          <CardTitle>Before you submit</CardTitle>
        </CardHeader>
        <ul className="grid gap-2 px-5 pb-5">
          {checklist.map((c) => (
            <li key={c.label} className="flex items-center gap-2.5 text-sm">
              {c.ok ? <CheckCircle2 className="size-4 text-success" aria-hidden /> : <Circle className="size-4 text-muted-foreground" aria-hidden />}
              <span className={cn(!c.ok && 'text-text-2')}>{c.label}</span>
              {!c.ok && <span className="text-xs text-muted-foreground">{c.hint}</span>}
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Rounds</CardTitle>
        </CardHeader>
        <ul className="divide-y divide-border border-t border-border">
          {rounds.map((r) => {
            const state = roundState(r)
            return (
              <li key={r.id} className="flex items-center gap-4 px-5 py-3.5">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{r.name}</div>
                  <div className="text-[13px] text-text-2">
                    {state === 'live' ? (r.ends_at ? `Open until ${formatDateTime(r.ends_at)}` : 'Open') : state === 'upcoming' ? `Opens ${formatDateTime(r.starts_at)}` : 'Closed'}
                    {submittedTo.has(r.id) && ' · Submitted'}
                  </div>
                </div>
                <Button disabled={state !== 'live' || !approved} variant={submittedTo.has(r.id) ? 'secondary' : 'primary'} onClick={() => setConfirm(r.id)}>
                  <Send /> {submittedTo.has(r.id) ? 'Resubmit' : 'Submit'}
                </Button>
              </li>
            )
          })}
          {rounds.length === 0 && <li className="px-5 py-4 text-sm text-muted-foreground">The organizers haven’t set up rounds yet.</li>}
        </ul>
      </Card>

      <Dialog open={Boolean(target)} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent title={`Submit ${project.name} to ${target?.name ?? 'this round'}?`} description={event.title}>
          <div className="grid gap-4">
            <dl className="divide-y divide-border rounded-lg border border-border text-sm">
              {[
                ['Description', project.description ? 'Included' : 'Missing'],
                ['Repository', project.repo_url?.replace('https://github.com/', '') ?? 'Not linked'],
                ['Files', `${files.data?.length ?? 0} attached`],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 px-4 py-2.5">
                  <dt className="text-text-2">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="flex items-start gap-2 rounded-lg bg-warning-soft px-4 py-3 text-sm text-warning">
              <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
              This saves a version and sends it to the judges. You can resubmit until {target?.ends_at ? formatDateTime(target.ends_at) : 'the deadline'}; the latest submission is the one judged.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirm(null)}>
                Back to editing
              </Button>
              <Button disabled={submit.isPending} onClick={() => confirm && submit.mutate(confirm, { onSuccess: () => setConfirm(null) })}>
                <Send /> {submit.isPending ? 'Submitting…' : `Submit to ${target?.name ?? 'round'}`}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
