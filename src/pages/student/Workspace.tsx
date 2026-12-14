import { ArrowLeft, Megaphone, QrCode, Ticket } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Link, useParams } from 'react-router'
import { useAuth } from '@/auth/useAuth'
import { EmptyState } from '@/components/EmptyState'
import { Markdown } from '@/components/Markdown'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useEvent, useMyRegistration, useRounds } from '@/features/events/api'
import { ROUND_TYPE_LABEL, roundState } from '@/features/events/rounds'
import { TeamCode } from '@/features/events/TeamCode'
import { useAnnouncements, useOutcomes, useSubmissions } from '@/features/workspace/api'
import { StageTracker } from '@/features/workspace/StageTracker'
import { buildStages } from '@/features/workspace/stages'
import { SubmissionForm } from '@/features/workspace/SubmissionForm'
import { formatDateTime, relative } from '@/lib/dates'

const STATUS_COPY = {
  pending: 'Your registration is waiting for the organizers to approve it.',
  approved: 'You’re in. Keep an eye on the rounds below.',
  waitlisted: 'You’re on the waitlist. We’ll notify you if a spot opens.',
  rejected: 'Your registration wasn’t approved for this event.',
  withdrawn: 'You withdrew from this event.',
} as const

/** Post-registration workspace: progress through the event's real rounds, submissions, pass and team. */
export function Workspace() {
  const { eventId } = useParams()
  const { profile } = useAuth()
  const event = useEvent(eventId)
  const rounds = useRounds(eventId)
  const registration = useMyRegistration(eventId)
  const reg = registration.data
  const submissions = useSubmissions(reg?.id)
  const outcomes = useOutcomes(reg?.id)
  const announcements = useAnnouncements(eventId)

  if (event.isPending || registration.isPending) return <Skeleton className="h-64 w-full" />
  if (!event.data || !reg || reg.status === 'withdrawn') {
    return (
      <EmptyState
        icon={Ticket}
        title="You’re not registered for this event."
        action={
          eventId ? (
            <Button asChild size="sm">
              <Link to={`/events/${eventId}`}>View the event</Link>
            </Button>
          ) : undefined
        }
      />
    )
  }

  const e = event.data
  const approved = reg.status === 'approved'
  const stages = rounds.data && outcomes.data ? buildStages(rounds.data, outcomes.data, approved) : undefined
  const eliminated = [...(outcomes.data?.values() ?? [])].includes('eliminated')
  const liveRounds = approved && !eliminated ? (rounds.data ?? []).filter((r) => roundState(r) === 'live') : []
  const nextDeadline = (rounds.data ?? []).find((r) => r.ends_at && new Date(r.ends_at) > new Date())
  const showPass = approved && e.mode !== 'online'

  return (
    <>
      <Link to={`/events/${e.id}`} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Event page
      </Link>
      <PageHeader title={e.title} description="Your workspace for this event" badges={<StatusBadge status={e.status} />} />

      <Card className="p-5">
        {stages ? <StageTracker stages={stages} /> : <Skeleton className="h-14 w-full" />}
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Status</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              <p>{eliminated ? 'Your run in this event has ended. Thanks for taking part!' : STATUS_COPY[reg.status]}</p>
              {nextDeadline && !eliminated && approved && (
                <p className="text-muted-foreground">
                  Next deadline: <span className="font-medium text-foreground">{nextDeadline.name}</span>, due{' '}
                  {relative(nextDeadline.ends_at!)} ({formatDateTime(nextDeadline.ends_at)})
                </p>
              )}
            </CardContent>
          </Card>

          {liveRounds.map((r) => (
            <Card key={r.id}>
              <CardHeader>
                <CardTitle>
                  {r.name} <span className="text-sm font-normal text-muted-foreground">· {ROUND_TYPE_LABEL[r.type]}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <Markdown>{r.instructions}</Markdown>
                {r.type === 'submission' ? (
                  submissions.data ? (
                    <SubmissionForm round={r} registrationId={reg.id} existing={submissions.data.get(r.id)} />
                  ) : (
                    <Skeleton className="h-40 w-full" />
                  )
                ) : r.type === 'quiz' ? (
                  <Button asChild className="self-start">
                    <Link to={`/events/${e.id}/rounds/${r.id}/quiz`}>{r.quiz_minutes ? `Start quiz · ${r.quiz_minutes} min` : 'Start quiz'}</Link>
                  </Button>
                ) : (
                  <p className="text-sm text-muted-foreground">The organizers will share how this round works.</p>
                )}
              </CardContent>
            </Card>
          ))}

          <Card>
            <CardHeader>
              <CardTitle>Announcements</CardTitle>
            </CardHeader>
            <CardContent>
              {announcements.data === undefined ? (
                <Skeleton className="h-16 w-full" />
              ) : announcements.data.length === 0 ? (
                <EmptyState icon={Megaphone} title="No announcements yet. Updates from the organizers appear here." />
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {announcements.data.map((a) => (
                    <li key={a.id} className="py-3 first:pt-0">
                      <p className="font-medium">{a.title}</p>
                      <p className="mb-1 text-xs text-muted-foreground">{relative(a.created_at)}</p>
                      <Markdown>{a.body}</Markdown>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <aside className="flex flex-col gap-4">
          {showPass && (
            <Card className="flex flex-col items-center gap-3 p-5 text-center">
              <h2 className="flex items-center gap-2 font-semibold">
                <QrCode className="size-4" aria-hidden /> Check-in pass
              </h2>
              <div className="rounded-lg bg-surface p-3">
                <QRCodeSVG value={`orin:checkin:${reg.id}`} size={168} level="M" aria-label="Check-in QR code" />
              </div>
              <p className="text-sm font-medium">{profile?.full_name}</p>
              <p className="font-mono text-[10px] break-all text-muted-foreground">{reg.id}</p>
              <p className="text-xs text-muted-foreground">
                {reg.checked_in_at ? `Checked in ${formatDateTime(reg.checked_in_at)}` : 'Show this at the venue to check in.'}
              </p>
            </Card>
          )}
          {reg.team_id && (
            <Card className="flex flex-col gap-3 p-5">
              <h2 className="font-semibold">Your team</h2>
              <TeamCode teamId={reg.team_id} />
              <Button asChild variant="secondary" size="sm">
                <Link to={`/teams/${reg.team_id}`}>Open team space: chat, tasks, files</Link>
              </Button>
            </Card>
          )}
        </aside>
      </div>
    </>
  )
}
