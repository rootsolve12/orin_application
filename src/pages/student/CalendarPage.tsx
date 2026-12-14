import { addDays, addMonths, format, isSameDay, isSameMonth, isToday } from 'date-fns'
import { PageHeader } from '@/components/PageHeader'
import { CalendarDays, ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { usePageCrumb } from '@/layouts/crumbs'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { useEventsByIds, useMyRegistrations, useMyRounds, useWatchlist } from '@/features/events/api'
import { KIND_LABEL, agenda, buildCalendarItems, itemsOn, monthGrid, monthTitle, toICS, weekDays, type CalItem, type CalKind } from '@/features/student/calendar'
import { cn } from '@/lib/utils'

type View = 'month' | 'week' | 'agenda'

const CHIP: Record<CalKind, string> = {
  deadline: 'bg-danger-soft text-danger',
  mine: 'bg-primary-soft text-primary-text',
  saved: 'bg-success-soft text-success',
}
const DOT: Record<CalKind, string> = { deadline: 'bg-danger', mine: 'bg-primary', saved: 'bg-success' }
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

function Chip({ item, time }: { item: CalItem; time?: boolean }) {
  return (
    <Link
      to={item.href}
      title={item.title}
      className={cn('block truncate rounded-md px-2 py-0.5 text-[12.5px] font-medium hover:brightness-95', CHIP[item.kind])}
    >
      {time && <span className="mr-1 font-mono text-[11px] opacity-80">{format(item.start, 'HH:mm')}</span>}
      {item.title}
    </Link>
  )
}

export function CalendarPage() {
  usePageCrumb('Calendar')
  const [view, setView] = useState<View>('month')
  const [cursor, setCursor] = useState(() => new Date())

  const regs = useMyRegistrations()
  const mineIds = regs.data?.filter((r) => r.status === 'approved' || r.status === 'pending' || r.status === 'waitlisted').map((r) => r.event_id)
  const watch = useWatchlist()
  const savedIds = watch.data?.map((w) => w.event_id)
  const allIds = mineIds && savedIds ? [...new Set([...mineIds, ...savedIds])] : undefined
  const events = useEventsByIds(allIds)
  const rounds = useMyRounds()

  const items = useMemo(() => {
    const map = events.data
    if (!map) return []
    const pick = (ids: string[] | undefined) => (ids ?? []).flatMap((id) => (map.get(id) ? [map.get(id)!] : []))
    return buildCalendarItems({ mine: pick(mineIds), saved: pick(savedIds), rounds: rounds.data ?? [] })
  }, [events.data, mineIds, savedIds, rounds.data])

  const loading = regs.isPending || watch.isPending || (Boolean(allIds?.length) && events.isPending)

  const step = (dir: 1 | -1) => setCursor((d) => (view === 'month' ? addMonths(d, dir) : addDays(d, 7 * dir)))

  const exportIcs = () => {
    const blob = new Blob([toICS(items, window.location.origin)], { type: 'text/calendar' })
    const url = URL.createObjectURL(blob)
    const a = Object.assign(document.createElement('a'), { href: url, download: 'orin-calendar.ics' })
    a.click()
    URL.revokeObjectURL(url)
  }

  const heading = view === 'week' ? `Week of ${format(weekDays(cursor)[0], 'd MMM yyyy')}` : view === 'agenda' ? 'Coming up' : monthTitle(cursor)

  return (
    <div className="grid gap-4">
      <PageHeader overline="My events" title="Calendar" description="Rounds, deadlines and events you’re part of, in one place." />
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-lg font-semibold tracking-[-0.01em]">{heading}</h2>
        <Segmented
          label="Calendar view"
          value={view}
          onChange={setView}
          options={[
            { value: 'month', label: 'Month' },
            { value: 'week', label: 'Week' },
            { value: 'agenda', label: 'Agenda' },
          ]}
        />
        {view !== 'agenda' && (
          <div className="flex gap-1.5">
            <Button variant="secondary" size="icon" aria-label="Previous" onClick={() => step(-1)}>
              <ChevronLeft />
            </Button>
            <Button variant="secondary" onClick={() => setCursor(new Date())}>
              Today
            </Button>
            <Button variant="secondary" size="icon" aria-label="Next" onClick={() => step(1)}>
              <ChevronRight />
            </Button>
          </div>
        )}
        <Button variant="secondary" onClick={exportIcs} disabled={!items.length} title="Download a file you can import into Google, Apple or Outlook calendar">
          <Download /> Export to calendar app
        </Button>
      </div>

      <div className="flex flex-wrap gap-4 text-[13px] text-text-2">
        {(Object.keys(KIND_LABEL) as CalKind[]).map((k) => (
          <span key={k} className="flex items-center gap-1.5">
            <span className={cn('size-2.5 rounded-[3px]', DOT[k])} /> {KIND_LABEL[k]}
          </span>
        ))}
      </div>

      {loading ? (
        <Skeleton className="h-[640px] w-full" />
      ) : view === 'agenda' ? (
        <Agenda items={items} />
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-card)] border border-border bg-surface">
          <div className="grid min-w-[720px] grid-cols-7">
            {WEEKDAYS.map((d) => (
              <div key={d} className="border-b border-border bg-sunken px-3 py-2 text-[13px] text-text-2">
                {d}
              </div>
            ))}
            {(view === 'month' ? monthGrid(cursor) : weekDays(cursor)).map((day, i) => {
              const dayItems = itemsOn(items, day)
              const outside = view === 'month' && !isSameMonth(day, cursor)
              return (
                <div
                  key={day.toISOString()}
                  className={cn(
                    'flex flex-col gap-1 border-border p-2',
                    view === 'month' ? 'min-h-[112px]' : 'min-h-[420px]',
                    i % 7 !== 6 && 'border-r',
                    view === 'month' && i < 35 && 'border-b',
                    outside && 'bg-sunken/50',
                  )}
                >
                  <span
                    className={cn(
                      'mb-0.5 grid size-6 place-items-center text-[13px] font-medium',
                      outside && 'text-muted-foreground',
                      isToday(day) && 'rounded-full bg-primary text-primary-foreground',
                    )}
                  >
                    {day.getDate()}
                  </span>
                  {(view === 'month' ? dayItems.slice(0, 3) : dayItems).map((it) => (
                    <Chip key={it.key} item={it} time={view === 'week' && isSameDay(it.start, day)} />
                  ))}
                  {view === 'month' && dayItems.length > 3 && (
                    <button type="button" onClick={() => { setCursor(day); setView('week') }} className="text-left text-xs text-text-2 hover:text-foreground">
                      +{dayItems.length - 3} more
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function Agenda({ items }: { items: CalItem[] }) {
  const [from] = useState(() => new Date())
  const groups = agenda(items, from)
  if (!groups.length)
    return (
      <EmptyState
        icon={CalendarDays}
        title="Nothing in the next 60 days"
        body="Register for or save events and they'll show up here with their round deadlines."
        action={
          <Button asChild>
            <Link to="/explore">Find events</Link>
          </Button>
        }
      />
    )
  return (
    <div className="divide-y divide-border rounded-[var(--radius-card)] border border-border bg-surface">
      {groups.map((g) => (
        <div key={g.day.toISOString()} className="grid gap-2 p-4 sm:grid-cols-[140px_1fr]">
          <div>
            <div className="text-[13px] font-semibold">{isToday(g.day) ? 'Today' : format(g.day, 'EEE d MMM')}</div>
            <div className="text-xs text-muted-foreground">{format(g.day, 'yyyy')}</div>
          </div>
          <div className="grid gap-1.5">
            {g.items.map((it) => (
              <Link key={it.key} to={it.href} className="flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-sunken">
                <span className={cn('size-2.5 shrink-0 rounded-[3px]', DOT[it.kind])} />
                <span className="w-12 font-mono text-xs text-text-2">{format(it.start, 'HH:mm')}</span>
                <span className="truncate text-sm font-medium">{it.title}</span>
                <span className="ml-auto text-xs text-muted-foreground">{KIND_LABEL[it.kind].replace(/s$/, '')}</span>
              </Link>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
