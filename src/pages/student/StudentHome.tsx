import { NpsCard } from '@/features/nps/NpsCard'
import { Award, CalendarClock, CalendarDays, ChevronRight, Clock, Compass, Eye, Inbox as InboxIcon, Radar, Ticket } from 'lucide-react'
import { GooeyFab } from '@/components/motion/GooeyFab'
import { PopNumber } from '@/components/motion/PopNumber'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '@/auth/useAuth'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Count } from '@/components/ui/count'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  useColleges,
  useEventsByIds,
  useExploreEvents,
  useMyRegistrations,
  useMyRounds,
  useRecentlyViewed,
  useRounds,
  useWatchlist,
} from '@/features/events/api'
import { EventCard } from '@/features/events/EventCard'
import { EventGrid } from '@/features/events/EventGrid'
import { useMyCertificates } from '@/features/profile/api'
import { weeklyDigest } from '@/features/student/digest'
import { useProfileCompletion } from '@/features/student/useProfileCompletion'
import { countdown, greeting, greetingName, roundPlace, thisWeek } from '@/features/student/today'
import { ROUND_TYPE_LABEL } from '@/features/events/rounds'
import { format } from 'date-fns'
import { formatDateTime, relative } from '@/lib/dates'
import { cn } from '@/lib/utils'
import type { OrinEvent, RegistrationStatus } from '@/lib/database.types'

const exploreAction = (
  <Button asChild size="sm">
    <Link to="/explore">Explore events</Link>
  </Button>
)

// On phones the four tabs are a 2x2 grid of pills so none is cut off; from sm up they are the usual underline tabs.
const HOME_TABS_LIST = 'grid h-auto grid-cols-2 gap-2 border-b-0 sm:flex sm:h-10 sm:gap-5 sm:border-b'
const HOME_TAB =
  'h-10 justify-between rounded-lg bg-sunken px-3 data-[state=active]:bg-primary-soft data-[state=active]:text-primary-text data-[state=active]:shadow-none sm:h-auto sm:justify-start sm:rounded-none sm:bg-transparent sm:px-0 sm:data-[state=active]:bg-transparent sm:data-[state=active]:text-foreground sm:data-[state=active]:shadow-[inset_0_-2px_0_var(--primary)]'

const REG_LABEL: Record<RegistrationStatus, string> = {
  pending: 'Awaiting approval',
  approved: 'Approved',
  waitlisted: 'Waitlisted',
  rejected: 'Not approved',
  withdrawn: 'Withdrawn',
}

/** Turns a list of rows that reference events into the events themselves, keeping order. */
function useOrderedEvents(ids: string[] | undefined) {
  const events = useEventsByIds(ids)
  if (ids === undefined) return undefined
  if (ids.length === 0) return []
  if (!events.data) return undefined
  return ids.map((id) => events.data.get(id)).filter((e): e is OrinEvent => Boolean(e))
}

function RegistrationsTab() {
  const regs = useMyRegistrations()
  const events = useOrderedEvents(regs.data?.map((r) => r.event_id))
  const statusOf = new Map(regs.data?.map((r) => [r.event_id, r.status]))
  return (
    <EventGrid
      events={events}
      empty={{ icon: Ticket, title: 'You haven’t registered for any events yet.', action: exploreAction }}
      footer={(e) => <p className="text-xs font-medium text-muted-foreground">{REG_LABEL[statusOf.get(e.id) ?? 'pending']}</p>}
    />
  )
}

function WatchlistTab() {
  const watch = useWatchlist()
  const events = useOrderedEvents(watch.data?.map((w) => w.event_id))
  return (
    <EventGrid
      events={events}
      empty={{ icon: Eye, title: 'Save events to your watchlist to keep an eye on them.', action: exploreAction }}
    />
  )
}

function RecentTab() {
  const recent = useRecentlyViewed()
  const events = useOrderedEvents(recent.data?.map((r) => r.event_id))
  return (
    <EventGrid events={events} empty={{ icon: Clock, title: 'Events you open will show up here.', action: exploreAction }} />
  )
}

type MyRound = NonNullable<ReturnType<typeof useMyRounds>['data']>[number]

const WEEK_MS = 7 * 86_400_000

/** Upcoming deadlines first (soonest on top), then rounds with no deadline, then closed ones. */
function roundOrder(r: MyRound, now: Date) {
  if (!r.ends_at) return 1e15
  const left = new Date(r.ends_at).getTime() - now.getTime()
  return left >= 0 ? left : 2e15 - left
}

function DeadlineChip({ endsAt, now }: { endsAt: string | null; now: Date }) {
  if (!endsAt) return <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium text-muted-foreground">No deadline</span>
  const left = new Date(endsAt).getTime() - now.getTime()
  if (left < 0) {
    return <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium text-muted-foreground">Ended {relative(endsAt)}</span>
  }
  return (
    <span
      className={cn(
        'rounded-full px-2 py-0.5 text-[11px] font-semibold',
        left <= WEEK_MS ? 'bg-warning-soft text-warning' : 'bg-primary-soft text-primary-text',
      )}
    >
      Due {relative(endsAt)}
    </span>
  )
}

function RoundRow({ round, eventTitle, now }: { round: MyRound; eventTitle?: string; now: Date }) {
  return (
    <Link
      to={`/events/${round.event_id}`}
      className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3 transition-colors hover:border-border-strong hover:bg-surface-muted"
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-text">
        <CalendarClock className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium leading-snug">{round.name}</p>
        <p className="truncate text-[13px] text-muted-foreground">{eventTitle ?? 'Event'}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] font-medium text-text-2">{ROUND_TYPE_LABEL[round.type]}</span>
          <DeadlineChip endsAt={round.ends_at} now={now} />
          {round.ends_at && <span className="text-xs text-muted-foreground">{formatDateTime(round.ends_at)}</span>}
        </div>
      </div>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  )
}

function MyRoundsTab() {
  const rounds = useMyRounds()
  const now = useNow()
  const events = useEventsByIds(rounds.data ? [...new Set(rounds.data.map((r) => r.event_id))] : undefined)

  if (rounds.isPending) return <Skeleton className="h-40 w-full" />
  if (!rounds.data?.length) {
    return <EmptyState icon={CalendarClock} title="Once you’re in an event, upcoming rounds and deadlines appear here." />
  }
  const ordered = [...rounds.data].sort((a, b) => roundOrder(a, now) - roundOrder(b, now))
  return (
    <ul className="flex flex-col gap-2.5">
      {ordered.map((r) => (
        <li key={r.id}>
          <RoundRow round={r} eventTitle={events.data?.get(r.event_id)?.title} now={now} />
        </li>
      ))}
    </ul>
  )
}

/** Re-renders every minute so countdowns stay current. */
function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])
  return now
}

/** The round the Up next card shows: the soonest one still open. */
function useNextRound(now: Date) {
  const rounds = useMyRounds()
  return { rounds, next: rounds.data?.find((r) => r.ends_at && new Date(r.ends_at) > now) }
}

function UpNext() {
  const now = useNow()
  const { rounds, next } = useNextRound(now)
  const events = useEventsByIds(rounds.data ? [...new Set(rounds.data.map((r) => r.event_id))] : undefined)
  const event = next ? events.data?.get(next.event_id) : undefined
  // Count from every round of the event, past ones too, so a later round never reads "2 of 2" too early.
  const allRounds = useRounds(next?.event_id)
  const place = next && allRounds.data ? roundPlace(allRounds.data, next.id) : undefined

  if (rounds.isPending) return <Skeleton className="h-[296px] w-full rounded-[var(--radius-card)]" />
  if (!next || !next.ends_at) {
    return (
      <section className="bn bn-hack relative flex min-h-[296px] flex-col justify-between overflow-hidden rounded-[var(--radius-card)] p-6 text-white">
        <p className="text-[11px] font-semibold tracking-[.07em] text-white/70 uppercase">Up next</p>
        <div className="relative z-10 flex flex-col gap-2">
          <h2 className="text-[26px] leading-8 font-semibold tracking-[-.02em]">Nothing due yet</h2>
          <p className="text-white/80">Register for an event and its rounds and deadlines show up here.</p>
          <div>
            <Button asChild variant="secondary" className="mt-2">
              <Link to="/explore">
                <Radar /> Find events
              </Link>
            </Button>
          </div>
        </div>
      </section>
    )
  }
  const c = countdown(next.ends_at, now)
  return (
    <section className="bn bn-hack relative flex min-h-[296px] flex-col gap-5 overflow-hidden rounded-[var(--radius-card)] p-6 text-white">
      <span aria-hidden className="absolute -top-16 -right-16 size-72 rounded-full border-2 border-white/15" />
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className="truncate text-[11px] font-semibold tracking-[.07em] text-white/70 uppercase">Up next · {event?.title ?? 'Your event'}</p>
          <h2 className="text-[26px] leading-8 font-semibold tracking-[-.02em]">{next.name}</h2>
          <p className="text-white/80">
            Due {format(new Date(next.ends_at), 'EEEE d MMM, HH:mm')} · {ROUND_TYPE_LABEL[next.type]}
          </p>
        </div>
        {place && (
          <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium">
            Round {place.index} of {place.total}
          </span>
        )}
      </div>
      <div className="relative z-10 flex gap-2" aria-label={`${c.days} days ${c.hours} hours ${c.minutes} minutes left`}>
        {[
          [c.days, 'days'],
          [c.hours, 'hrs'],
          [c.minutes, 'min'],
        ].map(([v, l]) => (
          <span key={l} className="flex w-[52px] flex-col items-center rounded-lg bg-white/12 py-1.5" aria-hidden>
            <span className="font-mono text-[22px] leading-7 font-medium tabular-nums">{String(v).padStart(2, '0')}</span>
            <span className="text-[11px] text-white/70">{l}</span>
          </span>
        ))}
      </div>
      <div className="relative z-10 mt-auto">
        <Button asChild variant="secondary">
          <Link to={`/events/${next.event_id}/workspace`}>Open workspace</Link>
        </Button>
      </div>
    </section>
  )
}

function ThisWeek() {
  const now = useNow()
  const regs = useMyRegistrations()
  const { rounds, next } = useNextRound(now)
  const myIds = regs.data?.filter((r) => r.status === 'approved' || r.status === 'pending').map((r) => r.event_id)
  const events = useEventsByIds(myIds)
  // The Up next card already shows the soonest round, so this list leaves it out. My rounds below stays complete.
  const items = rounds.data && events.data ? thisWeek(rounds.data, events.data, myIds ?? [], now).filter((i) => i.key !== `r-${next?.id}`) : undefined
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle>Next 7 days</CardTitle>
        <Link to="/calendar" className="text-[13px] font-medium text-primary-text hover:underline">
          Open calendar
        </Link>
      </CardHeader>
      {regs.data && !myIds?.length ? (
        <p className="p-4 text-sm text-muted-foreground">Nothing scheduled. Events you join show up here.</p>
      ) : items === undefined ? (
        <Skeleton className="m-4 h-32" />
      ) : items.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">Nothing else due in the next 7 days.</p>
      ) : (
        <ul className="divide-y divide-divider">
          {items.slice(0, 5).map((i) => (
            <li key={i.key}>
              <Link to={i.to} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-muted">
                <span className="flex w-9 shrink-0 flex-col items-center">
                  <span className="text-xs text-muted-foreground">{format(new Date(i.at), 'EEE')}</span>
                  <span className="text-[17px] font-semibold tabular-nums">{format(new Date(i.at), 'd')}</span>
                </span>
                <span className={cn('w-[3px] self-stretch rounded-full', i.tone === 'deadline' ? 'bg-danger' : 'bg-accent')} aria-hidden />
                <span className="min-w-0">
                  <span className="block truncate text-[13.5px] font-medium">{i.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {i.sub} · {format(new Date(i.at), 'HH:mm')}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function ProfileRing({ percent }: { percent: number }) {
  const r = 22
  const c = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 56 56" className="size-14 shrink-0 -rotate-90" role="img" aria-label={`Profile ${percent}% complete`}>
      <circle cx="28" cy="28" r={r} fill="none" strokeWidth="5" className="stroke-border" />
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        strokeWidth="5"
        strokeLinecap="round"
        className="stroke-primary transition-[stroke-dashoffset] duration-700"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - percent / 100)}
      />
    </svg>
  )
}

function Progress() {
  const done = useProfileCompletion()
  const todo = done.missing
  const regs = useMyRegistrations()
  const certs = useMyCertificates()
  const stats = [
    { label: 'Active registrations', value: regs.data?.filter((r) => r.status === 'approved').length },
    { label: 'Waiting for approval', value: regs.data?.filter((r) => r.status === 'pending' || r.status === 'waitlisted').length },
    { label: 'Certificates', value: certs.data?.length },
  ]
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your progress</CardTitle>
        <Link to="/journey" className="text-[13px] font-medium text-primary-text hover:underline">
          My events
        </Link>
      </CardHeader>
      <dl className="grid grid-cols-3 divide-x divide-divider">
        {stats.map((s) => (
          <div key={s.label} className="flex flex-col gap-1 p-4">
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
            <dd className="text-[26px] leading-8 font-semibold tabular-nums">{s.value ?? '–'}</dd>
          </div>
        ))}
      </dl>
      <div className="flex items-center gap-4 border-t border-divider p-4">
        <div className="relative">
          <ProfileRing percent={done.percent} />
          <span className="absolute inset-0 grid place-items-center text-xs font-semibold tabular-nums">{done.percent}%</span>
        </div>
        <div className="min-w-0 text-sm">
          <p className="font-medium">{todo.length === 0 ? 'Your profile is complete' : `Profile ${done.completed} of ${done.total} done`}</p>
          {todo.length > 0 && (
            <Link to={todo[0].to} className="text-[13px] text-primary-text hover:underline">
              Next: {todo[0].label.toLowerCase()}
            </Link>
          )}
        </div>
      </div>
      <div className="border-t border-divider px-4 py-3">
        <Link to="/certificates" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-primary-text hover:underline">
          <Award className="size-4" /> View certificates
        </Link>
      </div>
    </Card>
  )
}

function WeekRecap() {
  const now = useNow()
  const regs = useMyRegistrations()
  const certs = useMyCertificates()
  const rounds = useMyRounds()
  if (!regs.data || !certs.data || !rounds.data) return null
  const r = weeklyDigest(
    {
      joined: regs.data.map((x) => ({ at: x.created_at })),
      certificates: certs.data.map((x) => ({ at: x.issued_at })),
      deadlines: rounds.data.map((x) => ({ at: x.ends_at })),
    },
    now,
  )
  if (r.quiet) return null
  const cells = [
    { label: 'Events joined this week', value: r.joined },
    { label: 'Certificates earned this week', value: r.certificates },
    { label: 'Deadlines in the next 7 days', value: r.deadlines },
  ]
  return (
    <Card>
      <CardHeader>
        <CardTitle>Your week</CardTitle>
      </CardHeader>
      <dl className="grid grid-cols-3 divide-x divide-divider">
        {cells.map((c) => (
          <div key={c.label} className="flex flex-col gap-1 p-4">
            <dt className="text-xs text-muted-foreground">{c.label}</dt>
            <dd className="text-[26px] leading-8 font-semibold tabular-nums">
              <PopNumber value={c.value} />
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function PickedForYou() {
  const explore = useExploreEvents({ search: '', category: '', mode: '', when: 'upcoming' })
  const regs = useMyRegistrations()
  const colleges = useColleges()
  const mine = new Set(regs.data?.map((r) => r.event_id))
  const picks = explore.data?.filter((e) => e.status === 'published' && !mine.has(e.id)).slice(0, 4)
  if (picks && picks.length === 0) return null
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-4">
        <h2 className="text-[19px] leading-[26px] font-semibold tracking-[-.015em]">Picked for you</h2>
        <Link to="/explore" className="text-[13px] text-muted-foreground hover:text-foreground">
          See all in Find events
        </Link>
      </div>
      {picks === undefined ? (
        <Skeleton className="h-44 w-full" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {picks.map((e) => (
            <EventCard key={e.id} event={e} collegeName={colleges.data?.get(e.college_id)?.name} />
          ))}
        </div>
      )}
    </section>
  )
}

export function StudentHome() {
  const { profile } = useAuth()
  const now = useNow()
  const rounds = useMyRounds()
  const regs = useMyRegistrations()
  const watch = useWatchlist()
  const recent = useRecentlyViewed()
  const firstName = greetingName(profile?.full_name)
  const dueSoon = rounds.data?.filter((r) => {
    const left = r.ends_at ? new Date(r.ends_at).getTime() - now.getTime() : -1
    return left >= 0 && left <= 7 * 86_400_000
  }).length
  return (
    <>
      <NpsCard />
      <PageHeader
        overline={format(now, 'EEEE, d MMMM yyyy')}
        title={`${greeting(now)}${firstName ? `, ${firstName}` : ''}`}
        description={
          dueSoon === undefined
            ? undefined
            : dueSoon === 0
              ? 'Nothing due in the next 7 days.'
              : `You have ${dueSoon} ${dueSoon === 1 ? 'deadline' : 'deadlines'} in the next 7 days.`
        }
        actions={
          // One action at a time: with nothing registered the way forward is to find an event; otherwise the Up next card below leads.
          regs.data?.length === 0 ? (
            <Button asChild>
              <Link to="/explore">
                <Radar /> Find an event
              </Link>
            </Button>
          ) : undefined
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <UpNext />
        <ThisWeek />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <Card className="min-w-0 p-4 pt-1">
          <Tabs defaultValue="rounds">
            <TabsList className={HOME_TABS_LIST}>
              <TabsTrigger value="rounds" className={HOME_TAB}>
                My rounds {rounds.data && <Count value={rounds.data.length} />}
              </TabsTrigger>
              <TabsTrigger value="registrations" className={HOME_TAB}>
                Registrations {regs.data && <Count value={regs.data.length} />}
              </TabsTrigger>
              <TabsTrigger value="watchlist" className={HOME_TAB}>
                Watchlist {watch.data && <Count value={watch.data.length} />}
              </TabsTrigger>
              <TabsTrigger value="recent" className={HOME_TAB}>
                <span className="sm:hidden">Recent</span>
                <span className="hidden sm:inline">Recently viewed</span>{' '}
                {recent.data && <Count value={recent.data.length} />}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="rounds">
              <MyRoundsTab />
            </TabsContent>
            <TabsContent value="registrations">
              <RegistrationsTab />
            </TabsContent>
            <TabsContent value="watchlist">
              <WatchlistTab />
            </TabsContent>
            <TabsContent value="recent">
              <RecentTab />
            </TabsContent>
          </Tabs>
        </Card>
        <Progress />
      </div>
      <WeekRecap />
      <PickedForYou />
      <GooeyFab
        items={[
          { to: '/explore', label: 'Explore events', icon: <Compass className="size-5" /> },
          { to: '/calendar', label: 'Calendar', icon: <CalendarDays className="size-5" /> },
          { to: '/inbox', label: 'Inbox', icon: <InboxIcon className="size-5" /> },
        ]}
      />
    </>
  )
}
