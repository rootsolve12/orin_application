import { Download, Route } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { EventThumb } from '@/components/EventThumb'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Count } from '@/components/ui/count'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useJourney } from '@/features/student/api'
import { buildJourney, type JourneyRow, type JourneyTab } from '@/features/student/journey'
import { downloadCsv, toCsv } from '@/lib/csv'
import { formatDate, formatDateTime } from '@/lib/dates'
import type { RegistrationStatus } from '@/lib/database.types'
import { cn } from '@/lib/utils'

const TABS: { value: JourneyTab; label: string; empty: string }[] = [
  { value: 'active', label: 'Active', empty: 'Nothing running right now.' },
  { value: 'upcoming', label: 'Upcoming', empty: 'No upcoming events. Find one on Find events.' },
  { value: 'completed', label: 'Completed', empty: 'Events you finish show up here.' },
  { value: 'cancelled', label: 'Cancelled', empty: 'Nothing withdrawn or declined.' },
]

const REG_BADGE: Record<RegistrationStatus, { label: string; className: string }> = {
  approved: { label: 'Registered', className: 'bg-[var(--st-pub-bg)] text-[var(--st-pub)]' },
  pending: { label: 'Pending', className: 'bg-[var(--st-pending-bg)] text-[var(--st-pending)]' },
  waitlisted: { label: 'Waitlisted', className: 'bg-[var(--st-closed-bg)] text-[var(--st-closed)]' },
  rejected: { label: 'Not approved', className: 'bg-[var(--st-red-bg)] text-[var(--st-red)]' },
  withdrawn: { label: 'Withdrawn', className: 'bg-[var(--st-arch-bg)] text-[var(--st-arch)]' },
}

function statusOf(row: JourneyRow) {
  if (row.tab === 'active' && row.registration.status === 'approved' && !row.out)
    return { label: 'In progress', className: 'bg-[var(--st-prog-bg)] text-[var(--st-prog)]' }
  if (row.tab === 'completed') return row.out ? { label: 'Finished', className: 'bg-[var(--st-arch-bg)] text-[var(--st-arch)]' } : { label: 'Completed', className: 'bg-[var(--st-done-bg)] text-[var(--st-done)]' }
  return REG_BADGE[row.registration.status]
}

function deadlineCell(iso: string | null) {
  if (!iso) return <span className="text-muted-foreground">—</span>
  const ms = new Date(iso).getTime() - Date.now()
  const urgent = ms > 0 && ms < 3 * 86_400_000
  const d = Math.floor(ms / 86_400_000)
  const h = Math.floor((ms % 86_400_000) / 3_600_000)
  return (
    <span className={cn(urgent && 'font-semibold text-danger')}>
      {formatDate(iso)}
      {ms > 0 && ` · ${d > 0 ? `${d}d ${h}h` : `${h}h`}`}
    </span>
  )
}

export function Journey() {
  const [params, setParams] = useSearchParams()
  const journey = useJourney()
  const rows = journey.data
    ? buildJourney(journey.data.registrations, journey.data.events, journey.data.rounds, journey.data.outcomes)
    : undefined
  const tab = (TABS.find((t) => t.value === params.get('tab'))?.value ?? 'active') as JourneyTab
  const by = (t: JourneyTab) => rows?.filter((r) => r.tab === t) ?? []
  const teamName = (id: string | null) => {
    if (!id || !journey.data) return 'Solo'
    const t = journey.data.teams.find((x) => x.id === id)
    const n = journey.data.members.filter((m) => m.team_id === id).length
    return t ? `${t.name} (${n})` : 'Team'
  }

  const exportHistory = () => {
    if (!rows) return
    downloadCsv(
      'orin-journey.csv',
      toCsv(
        ['Event', 'Team', 'Stage', 'Status', 'Starts', 'Registered on'],
        rows.map((r) => [r.event.title, teamName(r.registration.team_id), r.stage, statusOf(r).label, formatDate(r.event.starts_at), formatDateTime(r.registration.created_at)]),
      ),
    )
  }

  return (
    <>
      <PageHeader
        title="My events"
        description={rows ? `${by('active').length} active · ${by('upcoming').length} upcoming · ${by('completed').length} completed` : undefined}
        actions={
          <Button variant="secondary" disabled={!rows?.length} onClick={exportHistory}>
            <Download /> Export history
          </Button>
        }
      />
      <Tabs value={tab} onValueChange={(v) => setParams({ tab: v }, { replace: true })}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
              {rows && <Count value={by(t.value).length} active={tab === t.value} />}
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map((t) => (
          <TabsContent key={t.value} value={t.value}>
            {rows === undefined ? (
              <Skeleton className="h-48 w-full" />
            ) : by(t.value).length === 0 ? (
              <EmptyState
                icon={Route}
                title={t.empty}
                action={
                  t.value === 'upcoming' && (
                    <Button asChild size="sm">
                      <Link to="/explore">Open Find events</Link>
                    </Button>
                  )
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-[var(--radius-card)] border border-border bg-surface">
                <table className="w-full min-w-[880px] text-left text-[13.5px]">
                  <caption className="sr-only">{t.label} events</caption>
                  <thead className="bg-surface-muted text-xs text-muted-foreground">
                    <tr>
                      {['Event', 'Team', 'Stage', 'Progress', 'Next deadline', 'Status', ''].map((h) => (
                        <th key={h} className="border-b border-border px-3 py-[9px] font-medium">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider">
                    {by(t.value).map((r) => {
                      const s = statusOf(r)
                      return (
                        <tr key={r.registration.id} className="hover:bg-surface-muted">
                          <td className="px-3 py-2.5">
                            <span className="flex items-center gap-3 font-medium">
                              <EventThumb event={r.event} className="size-9" />
                              {r.event.title}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-text-2">{teamName(r.registration.team_id)}</td>
                          <td className="px-3 py-2.5 text-text-2">{r.stage}</td>
                          <td className="px-3 py-2.5">
                            <span className="flex items-center gap-2">
                              <span className="h-1.5 w-20 overflow-hidden rounded-full bg-surface-3">
                                <span className="block h-full rounded-full bg-primary" style={{ width: `${r.progress}%` }} />
                              </span>
                              <span className="text-xs text-muted-foreground tabular-nums">{r.progress}%</span>
                            </span>
                          </td>
                          <td className="px-3 py-2.5">{deadlineCell(r.deadline)}</td>
                          <td className="px-3 py-2.5">
                            <span className={cn('inline-flex h-[22px] items-center gap-[5px] rounded-full px-2 text-xs font-medium whitespace-nowrap', s.className)}>
                              <span aria-hidden className="size-1.5 rounded-full bg-current" />
                              {s.label}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <Button variant="secondary" size="sm" asChild>
                              <Link to={r.registration.status === 'approved' ? `/events/${r.event.id}/workspace` : `/events/${r.event.id}`}>Open</Link>
                            </Button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </>
  )
}
