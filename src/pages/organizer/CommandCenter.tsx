import { Copy, Eye, FileBarChart, Pencil, ScanLine, SearchX } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { useAuth } from '@/auth/useAuth'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader, StatsBar } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useEvent, useRounds } from '@/features/events/api'
import { useDuplicate, useEventOrganizers, useEventRegistrations, useTransition } from '@/features/organizer/api'
import { AnalyticsTab } from '@/features/organizer/command/AnalyticsTab'
import { AnnouncementsTab } from '@/features/organizer/command/AnnouncementsTab'
import { CertificatesTab } from '@/features/organizer/command/CertificatesTab'
import { RegistrationsTab } from '@/features/organizer/command/RegistrationsTab'
import { AttendanceTab } from '@/features/organizer/command/AttendanceTab'
import { ResultsTab } from '@/features/organizer/command/ResultsTab'
import { ReadinessTab } from '@/features/organizer/command/ReadinessTab'
import { JudgesTab } from '@/features/organizer/command/JudgesTab'
import { RoundsTab } from '@/features/organizer/command/RoundsTab'
import { TeamTab } from '@/features/organizer/command/TeamTab'
import { ORGANIZER_ACTIONS, type LifecycleAction } from '@/features/organizer/lifecycle'
import { formatRange } from '@/lib/dates'

const TABS = ['readiness', 'registrations', 'attendance', 'rounds', 'judges', 'results', 'announcements', 'analytics', 'certificates', 'team'] as const

export function CommandCenter() {
  const { eventId } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { session } = useAuth()
  const event = useEvent(eventId)
  const rounds = useRounds(eventId)
  const regs = useEventRegistrations(eventId)
  const organizers = useEventOrganizers(eventId)
  const transition = useTransition(eventId ?? '')
  const duplicate = useDuplicate()
  const [pending, setPending] = useState<LifecycleAction | null>(null)
  const tab = TABS.find((t) => t === params.get('tab')) ?? 'registrations'

  if (event.isPending) return <Skeleton className="h-96 w-full" />
  if (!event.data) return <EmptyState icon={SearchX} title="This event doesn’t exist or you can’t manage it." />

  const e = event.data
  const isOrganizer = Boolean(organizers.data?.some((o) => o.user_id === session?.user.id))
  const isOwner = Boolean(organizers.data?.some((o) => o.user_id === session?.user.id && o.is_owner))
  const active = regs.data?.filter((r) => r.status !== 'withdrawn') ?? []
  const approved = active.filter((r) => r.status === 'approved')
  const canCheckIn = ['published', 'registration_closed', 'in_progress'].includes(e.status) && e.mode !== 'online'

  return (
    <>
      <PageHeader
        title={e.title}
        description={formatRange(e.starts_at, e.ends_at)}
        badges={<StatusBadge status={e.status} />}
        actions={
          <>
            <Button variant="ghost" size="sm" asChild>
              <Link to={`/events/${e.id}`}>
                <Eye /> View page
              </Link>
            </Button>
            {e.status !== 'archived' && (
              <Button variant="secondary" size="sm" asChild>
                <Link to={`/organizer/events/${e.id}/edit`}>
                  <Pencil /> Edit
                </Link>
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              disabled={duplicate.isPending}
              onClick={() => duplicate.mutate(e.id, { onSuccess: (copy) => navigate(`/organizer/events/${copy.id}/edit`) })}
            >
              <Copy /> Duplicate
            </Button>
            {['in_progress', 'completed', 'archived'].includes(e.status) && (
              <Button variant="ghost" size="sm" asChild>
                <Link to={`/organizer/events/${e.id}/report`}>
                  <FileBarChart /> Impact report
                </Link>
              </Button>
            )}
            {canCheckIn && (
              <Button variant="secondary" size="sm" asChild>
                <Link to={`/organizer/events/${e.id}/check-in`}>
                  <ScanLine /> Check-in
                </Link>
              </Button>
            )}
            {isOrganizer &&
              ORGANIZER_ACTIONS[e.status].map((a) => (
                <Button key={a.to} size="sm" variant={a.primary ? 'primary' : 'secondary'} onClick={() => setPending(a)}>
                  {a.label}
                </Button>
              ))}
          </>
        }
      />
      {e.status === 'pending_approval' && (
        <p className="rounded-lg bg-warning-soft p-3 text-sm text-warning">Waiting for your college admin to approve this event.</p>
      )}
      <StatsBar
        stats={[
          { label: 'Registrations', value: regs.data ? active.length : '–' },
          { label: 'Approved', value: regs.data ? approved.length : '–' },
          { label: 'To review', value: regs.data ? active.filter((r) => r.status === 'pending').length : '–' },
          { label: 'Checked in', value: regs.data ? approved.filter((r) => r.checked_in_at).length : '–' },
        ]}
      />
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })}>
        <TabsList>
          <TabsTrigger value="readiness">Readiness</TabsTrigger>
          <TabsTrigger value="registrations">Registrations</TabsTrigger>
          <TabsTrigger value="attendance">Attendance</TabsTrigger>
          <TabsTrigger value="rounds">Rounds & Shortlisting</TabsTrigger>
          <TabsTrigger value="judges">Evaluators</TabsTrigger>
          <TabsTrigger value="results">Results</TabsTrigger>
          <TabsTrigger value="announcements">Announcements</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          <TabsTrigger value="certificates">Certificates</TabsTrigger>
          <TabsTrigger value="team">Team</TabsTrigger>
        </TabsList>
        <TabsContent value="readiness">
          <ReadinessTab event={e} rounds={rounds.data} onOpenRounds={() => setParams({ tab: 'rounds' }, { replace: true })} />
        </TabsContent>
        <TabsContent value="attendance">
          <AttendanceTab event={e} />
        </TabsContent>
        <TabsContent value="registrations">
          <RegistrationsTab event={e} />
        </TabsContent>
        <TabsContent value="rounds">
          <RoundsTab rounds={rounds.data} />
        </TabsContent>
        <TabsContent value="results">
          <ResultsTab event={e} rounds={rounds.data} />
        </TabsContent>
        <TabsContent value="judges">
          <JudgesTab eventId={e.id} />
        </TabsContent>
        <TabsContent value="announcements">
          <AnnouncementsTab eventId={e.id} />
        </TabsContent>
        <TabsContent value="analytics">
          <AnalyticsTab event={e} rounds={rounds.data} />
        </TabsContent>
        <TabsContent value="certificates">
          <CertificatesTab event={e} />
        </TabsContent>
        <TabsContent value="team">
          <TeamTab eventId={e.id} isOwner={isOwner} />
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(pending)} onOpenChange={(o) => !o && setPending(null)}>
        {pending && (
          <DialogContent title={`${pending.label}?`} description={pending.confirm}>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setPending(null)}>
                Cancel
              </Button>
              <Button
                disabled={transition.isPending}
                onClick={() => transition.mutate({ to: pending.to }, { onSuccess: () => setPending(null) })}
              >
                {pending.label}
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  )
}
