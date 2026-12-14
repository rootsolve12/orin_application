import { FileBarChart, Printer } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader, StatsBar } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useEvent, useRounds } from '@/features/events/api'
import { useCertificatesForEvent, useEventRegistrations, useFunnelData } from '@/features/organizer/api'
import { buildFunnel } from '@/features/organizer/funnel'
import { buildImpact } from '@/features/organizer/impact'
import { formatRange } from '@/lib/dates'

/** A print-friendly summary an organizer can hand to their college or a sponsor. */
export function ImpactReport() {
  const { eventId } = useParams()
  const event = useEvent(eventId)
  const rounds = useRounds(eventId)
  const regs = useEventRegistrations(eventId)
  const certs = useCertificatesForEvent(eventId)
  const funnelData = useFunnelData(eventId, rounds.data)

  if (event.isPending || regs.isPending || certs.isPending || rounds.isPending || funnelData.isPending) return <Skeleton className="h-96 w-full" />
  if (!event.data || !regs.data || !certs.data || !rounds.data || !funnelData.data)
    return <EmptyState icon={FileBarChart} title="This report isn’t available." />

  const e = event.data
  const impact = buildImpact(regs.data, certs.data)
  const funnel = buildFunnel(regs.data, rounds.data, funnelData.data.submissions, funnelData.data.outcomes, e.status === 'completed' || e.status === 'archived')

  return (
    <>
      <PageHeader
        title={`Impact report: ${e.title}`}
        description={formatRange(e.starts_at, e.ends_at)}
        actions={
          <div className="flex gap-2 print:hidden">
            <Button variant="ghost" size="sm" asChild>
              <Link to={`/organizer/events/${e.id}`}>Back to event</Link>
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer /> Print or save as PDF
            </Button>
          </div>
        }
      />
      <div className="flex flex-col gap-6">
        <StatsBar
          stats={[
            { label: 'Registered', value: impact.registered },
            { label: 'Approved', value: impact.approved },
            { label: 'Attended', value: impact.approved ? `${impact.attended} (${impact.attendanceRate}%)` : '–' },
            { label: 'Certificates issued', value: impact.certificatesTotal },
          ]}
        />
        <Card>
          <CardHeader>
            <CardTitle>Participation funnel</CardTitle>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <tbody>
                {funnel.map((s) => (
                  <tr key={s.label} className="border-b border-border last:border-0">
                    <td className="py-2">{s.label}</td>
                    <td className="py-2 text-right font-medium tabular-nums">{s.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recognition</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {impact.certificatesTotal === 0 ? (
              <p className="text-muted-foreground">No certificates have been issued yet.</p>
            ) : (
              <p>
                {impact.certificates.winner} winner, {impact.certificates.merit} merit and {impact.certificates.participation} participation certificates.
                {e.skills.length > 0 && ` Skills evidenced: ${e.skills.join(', ')}.`}
              </p>
            )}
            {impact.teams > 0 && <p className="mt-2">{impact.teams} teams took part.</p>}
          </CardContent>
        </Card>
        <p className="text-xs text-muted-foreground">Every number here is counted from records in Orin. Nothing is estimated.</p>
      </div>
    </>
  )
}
