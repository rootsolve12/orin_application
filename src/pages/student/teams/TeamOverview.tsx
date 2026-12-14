import { ArrowRight, CheckCircle2, Circle, CircleDot } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar } from '@/features/profile/Avatar'
import { countdown } from '@/features/student/today'
import { useActivity, useTasks } from '@/features/teams/api'
import { ACTIVITY_VERB, progress } from '@/features/teams/board'
import { memberName, useTeamContext } from '@/features/teams/context'
import { initials } from '@/lib/avatar'
import { relative } from '@/lib/dates'

/** Team overview (atlas STU-22W): what's due, what's left, what changed, who's here. */
export function TeamOverview() {
  const { team, members, rounds, event } = useTeamContext()
  const tasks = useTasks(team.id)
  const activity = useActivity(team.id)
  const [now] = useState(() => new Date())
  const next = rounds.find((r) => r.ends_at && new Date(r.ends_at) > now)
  const left = next?.ends_at ? countdown(next.ends_at, now) : null
  const p = progress(tasks.data ?? [])
  const shown = [...(tasks.data ?? [])].sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done')).slice(0, 8)

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="grid gap-6">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>{next ? `${next.name} readiness` : 'Team progress'}</CardTitle>
            {left && (
              <span className={left.days < 3 ? 'text-sm font-semibold text-danger' : 'text-sm text-text-2'}>
                Due in {left.days ? `${left.days}d ` : ''}
                {left.hours}h
              </span>
            )}
          </CardHeader>
          <div className="grid gap-4 px-5 pb-5">
            <div className="flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-3" role="progressbar" aria-valuenow={p.percent} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${p.percent}%` }} />
              </div>
              <span className="text-[13px] text-text-2">
                {p.done} of {p.total} done
              </span>
            </div>
            {shown.length ? (
              <div className="grid gap-2 sm:grid-cols-2">
                {shown.map((t) => {
                  const Icon = t.status === 'done' ? CheckCircle2 : t.status === 'todo' ? Circle : CircleDot
                  return (
                    <Link key={t.id} to="tasks" className="flex items-center gap-2.5 rounded-lg bg-sunken px-3 py-2.5 text-sm hover:bg-surface-3">
                      <Icon className={t.status === 'done' ? 'size-4 text-success' : 'size-4 text-muted-foreground'} aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{t.title}</span>
                      {t.assignee_id && (
                        <span className="grid size-6 place-items-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground" title={memberName(members, t.assignee_id)}>
                          {initials(memberName(members, t.assignee_id))[0]}
                        </span>
                      )}
                    </Link>
                  )
                })}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No tasks yet. <Link to="tasks" className="font-medium text-primary-text hover:underline">Plan the work</Link> so everyone knows who does what.
              </p>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent activity</CardTitle>
          </CardHeader>
          {activity.data?.length ? (
            <ul className="divide-y divide-border border-t border-border">
              {activity.data.map((a) => {
                const who = memberName(members, a.actor_id)
                return (
                  <li key={a.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <Avatar name={who} url={members.find((m) => m.id === a.actor_id)?.avatar_url} className="size-8 text-xs" />
                    <span className="min-w-0 flex-1">
                      <b className="font-semibold">{who.split(' ')[0]}</b> {ACTIVITY_VERB[a.kind]} {a.kind !== 'joined' && <b className="font-semibold">{a.subject}</b>}
                      {a.kind === 'joined' && 'the team'}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{relative(a.created_at)}</span>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="px-5 pb-5 text-sm text-muted-foreground">Uploads, new tasks and finished work show up here.</p>
          )}
        </Card>
      </div>

      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Members</CardTitle>
          </CardHeader>
          <ul className="divide-y divide-border border-t border-border">
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-5 py-3">
                <Avatar name={m.full_name} url={m.avatar_url} className="size-10 text-sm" />
                <div className="min-w-0">
                  <Link to={`/p/${m.id}`} className="block truncate font-medium hover:underline">
                    {m.full_name || 'Member'}
                  </Link>
                  <span className="text-[13px] text-text-2">{m.id === team.leader_id ? 'Team lead' : 'Member'}</span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        {event && (
          <Card className="grid gap-2 p-5">
            <span className="text-[11px] font-semibold tracking-[0.08em] text-text-2 uppercase">Submissions and rounds</span>
            <p className="text-sm text-text-2">Submit work, see round results and your event pass.</p>
            <Button asChild variant="secondary" className="mt-1">
              <Link to={`/events/${event.id}/workspace`}>
                Open event workspace <ArrowRight />
              </Link>
            </Button>
          </Card>
        )}
      </div>
    </div>
  )
}
