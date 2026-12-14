import { Copy, UserPlus, Users } from 'lucide-react'
import { NavLink, Outlet, useParams } from 'react-router'
import { toast } from 'sonner'
import { useAuth } from '@/auth/useAuth'
import { EmptyState } from '@/components/EmptyState'
import { Button } from '@/components/ui/button'
import { Count } from '@/components/ui/count'
import { Dialog, DialogContent, DialogTrigger } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { useEvent, useRounds, useTeam } from '@/features/events/api'
import { roundState } from '@/features/events/rounds'
import { AvatarGroup } from '@/components/motion/AvatarGroup'
import { useFiles, useTasks } from '@/features/teams/api'
import type { TeamContext } from '@/features/teams/context'
import { usePageCrumb } from '@/layouts/crumbs'
import { initials } from '@/lib/avatar'
import { cn } from '@/lib/utils'

/** Team header and tabs shared by every workspace tab (atlas STU-22W to STU-25W). */
export function TeamLayout() {
  const { teamId } = useParams()
  const { session } = useAuth()
  const team = useTeam(teamId)
  const event = useEvent(team.data?.team.event_id)
  const rounds = useRounds(team.data?.team.event_id)
  const tasks = useTasks(teamId)
  const files = useFiles(teamId)
  usePageCrumb(team.data?.team.name ?? 'Team')

  if (team.isPending) return <Skeleton className="h-40 w-full" />
  if (!team.data || !session) return <EmptyState icon={Users} title="You’re not on this team" body="Ask the team lead for the join code." />

  const { team: t, members } = team.data
  const live = (rounds.data ?? []).find((r) => roundState(r) === 'live')
  const openTasks = (tasks.data ?? []).filter((x) => x.status !== 'done').length
  const ctx: TeamContext = { team: t, members, event: event.data ?? null, rounds: rounds.data ?? [], me: session.user.id }
  const tabs = [
    { to: '', label: 'Overview', end: true },
    { to: 'chat', label: 'Chat' },
    { to: 'tasks', label: 'Tasks', count: openTasks },
    { to: 'files', label: 'Files', count: files.data?.length },
  ]

  return (
    <>
      <header className="flex flex-wrap items-center gap-4">
        <div className={cn('grid size-16 shrink-0 place-items-center rounded-2xl text-2xl font-semibold text-white', 'bg-[linear-gradient(135deg,#5A3FE0,#12A594)]')}>
          {initials(t.name)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.02em]">{t.name}</h1>
            {event.data && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-0.5 text-[13px] font-medium text-primary-text">
                <span className="size-1.5 rounded-full bg-primary" />
                {[event.data.title, live?.name].filter(Boolean).join(' · ')}
              </span>
            )}
          </div>
          <p className="text-[14px] text-text-2">
            {[event.data?.category, `${members.length} ${members.length === 1 ? 'member' : 'members'}`].filter(Boolean).join(' · ')}
          </p>
        </div>
        <AvatarGroup people={members.map((m) => ({ id: m.id, name: m.full_name, url: m.avatar_url }))} max={5} />
        <Dialog>
          <DialogTrigger asChild>
            <Button>
              <UserPlus /> Invite
            </Button>
          </DialogTrigger>
          <DialogContent title="Invite teammates" description="Share this code. They enter it on the event’s registration page to join.">
            <div className="flex items-center gap-3">
              <code className="rounded-lg bg-sunken px-4 py-2 font-mono text-xl tracking-[0.2em]">{t.join_code}</code>
              <Button
                variant="secondary"
                onClick={() => {
                  void navigator.clipboard.writeText(t.join_code)
                  toast.success('Join code copied')
                }}
              >
                <Copy /> Copy
              </Button>
            </div>
            {event.data && (
              <p className="mt-3 text-sm text-text-2">
                Teams of {event.data.team_min}–{event.data.team_max}. You have {members.length}.
              </p>
            )}
          </DialogContent>
        </Dialog>
      </header>

      <nav aria-label="Team" className="-mt-2 flex h-10 items-stretch gap-6 overflow-x-auto border-b border-border">
        {tabs.map((tab) => (
          <NavLink
            key={tab.label}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              cn(
                '-mb-px inline-flex items-center gap-1.5 border-b-2 border-transparent text-[14px] font-medium whitespace-nowrap text-muted-foreground hover:text-foreground',
                isActive && 'border-primary text-foreground',
              )
            }
          >
            {tab.label}
            {Boolean(tab.count) && <Count value={tab.count!} />}
          </NavLink>
        ))}
      </nav>

      <Outlet context={ctx} />
    </>
  )
}
