import { CheckCircle2, TriangleAlert } from 'lucide-react'
import { PageHeader, StatsBar } from '@/components/PageHeader'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useSystemHealth } from '@/features/platform/api'
import { relative } from '@/lib/dates'
import { IncidentAdmin } from '@/pages/admin/IncidentAdmin'

/** Live numbers from the database: queues that need people, notification volume, and the reminder job. */
export function SystemHealth() {
  const health = useSystemHealth()
  const h = health.data
  const jobOk = h?.reminder_job_scheduled && (h.reminder_job_last_status === null || h.reminder_job_last_status === 'succeeded')

  return (
    <div className="grid max-w-4xl gap-5">
      <PageHeader overline="Platform" title="System health" description="Counts straight from the database. Refreshes every 30 seconds." />
      {!h ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <>
          <Card className="flex items-start gap-3 p-4">
            {jobOk ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden /> : <TriangleAlert className="mt-0.5 size-5 shrink-0 text-danger" aria-hidden />}
            <div>
              <p className="font-medium">
                {!h.reminder_job_scheduled ? 'The reminder job is not scheduled' : jobOk ? 'The reminder job is running' : `The reminder job last ended as “${h.reminder_job_last_status}”`}
              </p>
              <p className="text-sm text-muted-foreground">
                It sends round-open and due-in-24-hours reminders every 15 minutes.
                {h.reminder_job_last_run && ` Last run ${relative(h.reminder_job_last_run)}.`}
                {h.last_reminder_at ? ` Last reminder sent ${relative(h.last_reminder_at)}.` : ' No reminders sent yet.'}
              </p>
            </div>
          </Card>
          <h2 className="text-sm font-semibold">Waiting for a person</h2>
          <StatsBar
            stats={[
              { label: 'Events awaiting approval', value: h.events_awaiting_approval },
              { label: 'Oldest waiting', value: h.oldest_approval_hours === null ? '–' : `${h.oldest_approval_hours} h` },
              { label: 'Organizer requests', value: h.organizer_requests_pending },
              { label: 'College requests', value: h.college_requests_pending },
            ]}
          />
          <StatsBar
            stats={[
              { label: 'Open moderation flags', value: h.open_flags },
              { label: 'Open support tickets', value: h.open_tickets },
            ]}
          />
          <h2 className="text-sm font-semibold">Activity</h2>
          <StatsBar
            stats={[
              { label: 'Notifications, 24 h', value: h.notifications_24h },
              { label: 'Unread overall', value: h.notifications_unread },
              { label: 'Reminders sent, 24 h', value: h.reminders_sent_24h },
              { label: 'Audit entries, 24 h', value: h.audit_24h },
            ]}
          />
          <h2 className="text-sm font-semibold">Storage</h2>
          <StatsBar stats={[{ label: 'Database size', value: `${h.database_mb} MB` }]} />
        </>
      )}
      <IncidentAdmin />
    </div>
  )
}
