import { NpsCard } from '@/features/nps/NpsCard'
import { Activity, ArrowRight, Building2, CalendarCheck, Flag, GraduationCap, LifeBuoy, ShieldCheck, Ticket, UserCheck, Users } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/auth/useAuth'
import { usePlatformStats, useRecentAudit } from '@/features/admin/api'
import { describeAction } from '@/features/admin/audit'
import { usePeople } from '@/features/college/api'
import { usePlatformStatus, useSystemHealth } from '@/features/platform/api'
import { ROLE_LABEL } from '@/lib/roles'
import { relative } from '@/lib/dates'
import { cn } from '@/lib/utils'
import type { AppRole } from '@/lib/database.types'

function Kpi({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="rounded-[var(--radius-card)] border border-border bg-surface p-4">
      <div className="flex items-center gap-2 text-[13px] text-muted-foreground">
        <Icon className="size-4" aria-hidden /> {label}
      </div>
      <div className="mt-2 text-[30px] leading-none font-semibold tracking-[-0.02em]">{value}</div>
      {hint && <div className="mt-1.5 text-xs text-muted-foreground">{hint}</div>}
    </div>
  )
}

function Queue({ icon: Icon, count, label, to }: { icon: LucideIcon; count: number; label: string; to: string }) {
  return (
    <Link
      to={to}
      className={cn(
        'flex items-center gap-3 rounded-xl border px-4 py-3 transition-colors hover:bg-surface-muted',
        count > 0 ? 'border-primary/40 bg-primary-soft' : 'border-border bg-surface',
      )}
    >
      <Icon className={cn('size-5 shrink-0', count > 0 ? 'text-primary' : 'text-muted-foreground')} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-xl leading-6 font-semibold">{count}</span>
        <span className="block truncate text-[13px] text-muted-foreground">{label}</span>
      </span>
      <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
    </Link>
  )
}

const ROLE_ORDER: AppRole[] = ['student', 'organizer', 'college_admin', 'super_admin']

/** The platform command centre: what needs a decision, how big Orin is, and what just happened. */
export function AdminDashboard() {
  const { profile } = useAuth()
  const stats = usePlatformStats()
  const health = useSystemHealth()
  const status = usePlatformStatus()
  const audit = useRecentAudit(10)
  const people = usePeople(audit.data?.flatMap((r) => (r.actor_id ? [r.actor_id] : [])))
  const s = stats.data
  const h = health.data
  const totalUsers = s ? Object.values(s.users_by_role).reduce((a, b) => a + (b ?? 0), 0) : 0
  const jobOk = h?.reminder_job_scheduled && (h.reminder_job_last_status === null || h.reminder_job_last_status === 'succeeded')
  const firstName = profile?.full_name?.split(' ')[0]

  return (
    <>
      <NpsCard />
      <PageHeader
        overline="Platform admin"
        title="Overview"
        description={`${firstName ? `Welcome back, ${firstName}. ` : ''}Every college, event and privileged action on Orin.`}
        badges={
          status.data?.maintenance ? (
            <span className="rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-medium text-warning">Maintenance mode on</span>
          ) : (
            <span className="rounded-full bg-success-soft px-2.5 py-0.5 text-xs font-medium text-success">All systems normal</span>
          )
        }
      />

      <section className="grid gap-3" aria-label="Needs a decision">
        <h2 className="text-sm font-semibold">Needs a decision</h2>
        {!h ? (
          <Skeleton className="h-20 w-full" />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <Queue icon={Building2} count={h.college_requests_pending} label="College admin requests" to="/admin/college-requests" />
            <Queue icon={CalendarCheck} count={h.events_awaiting_approval} label="Events awaiting approval" to="/admin/colleges" />
            <Queue icon={UserCheck} count={h.organizer_requests_pending} label="Organizer requests" to="/admin/colleges" />
            <Queue icon={Flag} count={h.open_flags} label="Open event reports" to="/admin/moderation" />
            <Queue icon={Ticket} count={h.open_tickets} label="Open support tickets" to="/admin/support" />
          </div>
        )}
      </section>

      <section className="grid gap-3" aria-label="Platform at a glance">
        <h2 className="text-sm font-semibold">Platform at a glance</h2>
        {!s ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi icon={Users} label="People" value={totalUsers} hint={`${s.users_by_role.student ?? 0} students`} />
            <Kpi icon={GraduationCap} label="Active colleges" value={s.colleges_by_status.active ?? 0} hint={`${s.colleges_by_status.suspended ?? 0} suspended`} />
            <Kpi icon={CalendarCheck} label="Live events" value={s.events_by_status.in_progress ?? 0} hint={`${s.events_by_status.published ?? 0} open for registration`} />
            <Kpi icon={ShieldCheck} label="Registrations" value={s.registrations} hint={`${s.registrations_30d} in the last 30 days`} />
          </div>
        )}
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="p-2">
          <div className="flex items-center justify-between px-3 pt-2 pb-1">
            <h2 className="text-sm font-semibold">Recent activity</h2>
            <Link to="/admin/audit-log" className="flex items-center gap-1 text-xs font-medium text-primary hover:underline">
              Activity log <ArrowRight className="size-3" />
            </Link>
          </div>
          {audit.data === undefined ? (
            <Skeleton className="m-3 h-20" />
          ) : audit.data.length === 0 ? (
            <p className="px-3 py-4 text-sm text-muted-foreground">Nothing has happened yet.</p>
          ) : (
            <ul>
              {audit.data.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="font-medium">{r.actor_id ? (people.data?.get(r.actor_id)?.full_name ?? 'Someone') : 'Orin'}</span> {describeAction(r.action)}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{relative(r.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="grid gap-4">
          <Card className="grid gap-3 p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Activity className="size-4" aria-hidden /> System
            </h2>
            {!h ? (
              <Skeleton className="h-16" />
            ) : (
              <dl className="grid gap-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Reminder job</dt>
                  <dd className={jobOk ? 'text-success' : 'text-danger'}>{jobOk ? 'Running' : 'Needs attention'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Database</dt>
                  <dd>{h.database_mb} MB</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Actions, 24 h</dt>
                  <dd>{h.audit_24h}</dd>
                </div>
              </dl>
            )}
            <Link to="/admin/health" className="text-xs font-medium text-primary hover:underline">
              Open system health
            </Link>
          </Card>

          <Card className="grid gap-3 p-4">
            <h2 className="text-sm font-semibold">People by role</h2>
            {!s ? (
              <Skeleton className="h-16" />
            ) : (
              <ul className="grid gap-2.5">
                {ROLE_ORDER.map((role) => {
                  const n = s.users_by_role[role] ?? 0
                  return (
                    <li key={role} className="grid gap-1">
                      <div className="flex justify-between text-[13px]">
                        <span>{ROLE_LABEL[role]}</span>
                        <span className="text-muted-foreground">{n}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-sunken" aria-hidden>
                        <div className="h-full rounded-full bg-primary" style={{ width: `${totalUsers ? (n / totalUsers) * 100 : 0}%` }} />
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
            <Link to="/admin/users" className="text-xs font-medium text-primary hover:underline">
              Manage users and roles
            </Link>
          </Card>

          <Card className="grid gap-2 p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <LifeBuoy className="size-4" aria-hidden /> Quick links
            </h2>
            {[
              ['/admin/platform', 'Platform controls and maintenance'],
              ['/admin/analytics', 'Analytics'],
              ['/admin/colleges', 'All colleges'],
            ].map(([to, label]) => (
              <Link key={to} to={to} className="text-sm hover:text-primary">
                {label}
              </Link>
            ))}
          </Card>
        </div>
      </div>
    </>
  )
}
