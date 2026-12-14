import { CalendarDays, Columns2, MapPin, Search, SearchX, SlidersHorizontal, Sparkles, Trophy, Users, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '@/auth/useAuth'
import { usePageCrumb } from '@/layouts/crumbs'
import { EmptyState } from '@/components/EmptyState'
import { EventThumb } from '@/components/EventThumb'
import { PageHeader } from '@/components/PageHeader'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Input, Label, Select } from '@/components/ui/input'
import { Segmented } from '@/components/ui/segmented'
import { SkeletonCards } from '@/components/ui/skeleton'
import { useColleges, useMyRegistrations, useRegistrationCounts, useWatchlist } from '@/features/events/api'
import { EVENT_CATEGORIES } from '@/features/events/categories'
import { EventCard } from '@/features/events/EventCard'
import { MODE_LABEL } from '@/features/events/registration'
import { SaveButton } from '@/features/events/SaveButton'
import { useJourney } from '@/features/student/api'
import { matchScore, readRadarFilters, useRadarEvents, type Match, type RadarSort } from '@/features/student/radar'
import { formatDate } from '@/lib/dates'
import type { EventMode, OrinEvent } from '@/lib/database.types'
import { cn } from '@/lib/utils'

const MODES: EventMode[] = ['online', 'offline', 'hybrid']
const PLURAL: Record<string, string> = { Hackathon: 'Hackathons', Competition: 'Competitions', Fest: 'Fests', Workshop: 'Workshops', Seminar: 'Seminars', Cultural: 'Cultural', Sports: 'Sports' }

function rewardText(e: OrinEvent): string | null {
  const r = e.rewards.find((x) => x.amount) ?? e.rewards[0]
  return r ? (r.amount ?? r.title) : null
}

function closingText(e: OrinEvent): { text: string; urgent: boolean } | null {
  if (!e.registration_closes_at) return null
  const days = Math.ceil((new Date(e.registration_closes_at).getTime() - Date.now()) / 86_400_000)
  if (days < 0) return null
  return { text: `Closes ${formatDate(e.registration_closes_at).replace(/ \d{4}$/, '')}`, urgent: days <= 5 }
}

function MatchLine({ match, event }: { match: Match; event: OrinEvent }) {
  const closing = closingText(event)
  return (
    <div className="flex items-center justify-between gap-2 text-[13px]">
      <span className="flex min-w-0 items-center gap-1.5">
        <Sparkles className="size-4 shrink-0 text-primary-text" aria-hidden />
        <span className="font-semibold text-primary-text tabular-nums">{match.score}%</span>
        <span className="truncate text-muted-foreground">{match.reason}</span>
      </span>
      {closing && <span className={cn('shrink-0', closing.urgent ? 'text-danger' : 'text-muted-foreground')}>{closing.text}</span>}
    </div>
  )
}

export function Explore({ search = false }: { search?: boolean }) {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const filters = readRadarFilters(params)
  const events = useRadarEvents(filters, profile?.college_id)
  const colleges = useColleges()
  const counts = useRegistrationCounts(events.data?.map((e) => e.id))
  const journey = useJourney()
  const myRegs = useMyRegistrations()
  const watch = useWatchlist()
  const [view, setView] = useState<'grid' | 'list'>(search ? 'list' : 'grid')
  const [q, setQ] = useState(filters.q)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const toggleIn = (key: string, current: string[], value: string) =>
    set(key, (current.includes(value) ? current.filter((v) => v !== value) : [...current, value]).join(','))

  const pastCategories = [...new Set((journey.data?.events ?? []).map((e) => e.category).filter((c): c is string => Boolean(c)))]
  const registered = new Set(myRegs.data?.map((r) => r.event_id))
  const scored = (events.data ?? []).map((e) => ({ event: e, match: matchScore(e, profile, pastCategories) }))
  if (filters.sort === 'match') scored.sort((a, b) => b.match.score - a.match.score)
  const institutions = new Set(scored.map((s) => s.event.college_id)).size
  const savedCount = watch.data?.length ?? 0
  const activeChips = [
    ...filters.categories.map((c) => ({ key: `c-${c}`, label: c, clear: () => toggleIn('category', filters.categories, c) })),
    ...filters.modes.map((m) => ({ key: `m-${m}`, label: MODE_LABEL[m], clear: () => toggleIn('mode', filters.modes, m) })),
    ...(filters.myCollege ? [{ key: 'mine', label: 'My college', clear: () => set('mine', '') }] : []),
    ...(filters.teamOnly ? [{ key: 'team', label: 'Team events', clear: () => set('team', '') }] : []),
  ]

  const results =
    events.data === undefined ? (
      <SkeletonCards count={6} />
    ) : scored.length === 0 ? (
      <EmptyState
        icon={SearchX}
        title="No events match"
        body="Try fewer filters or a different search."
        action={
          <Button size="sm" variant="secondary" onClick={() => setParams({}, { replace: true })}>
            Reset filters
          </Button>
        }
      />
    ) : view === 'grid' ? (
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {scored.map(({ event: e, match }) => (
          <EventCard
            key={e.id}
            event={e}
            collegeName={colleges.data?.get(e.college_id)?.name}
            corner={<SaveButton eventId={e.id} title={e.title} />}
            footer={<MatchLine match={match} event={e} />}
          />
        ))}
      </div>
    ) : (
      <ul className="divide-y divide-divider overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface">
        {scored.map(({ event: e, match }) => {
          const reward = rewardText(e)
          return (
            <li key={e.id} className="flex items-center gap-4 p-4 hover:bg-surface-muted">
              <EventThumb event={e} className="h-16 w-24" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/events/${e.id}`} className="text-[15px] font-semibold hover:underline">
                    {e.title}
                  </Link>
                  <StatusBadge status={e.status} />
                </div>
                <p className="truncate text-[13px] text-muted-foreground">{[e.category, colleges.data?.get(e.college_id)?.name].filter(Boolean).join(' · ')}</p>
                <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-text-2">
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="size-3.5" aria-hidden /> {e.starts_at ? formatDate(e.starts_at) : 'Date TBA'}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5" aria-hidden /> {MODE_LABEL[e.mode]}
                  </span>
                  {counts.data && (
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3.5" aria-hidden /> {counts.data.get(e.id) ?? 0} registered
                    </span>
                  )}
                  {reward && (
                    <span className="inline-flex items-center gap-1">
                      <Trophy className="size-3.5" aria-hidden /> {reward}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <span className="text-[13px] font-semibold text-primary-text">{match.score}% match</span>
                <Button size="sm" variant="secondary" asChild>
                  <Link to={registered.has(e.id) ? `/events/${e.id}/workspace` : `/events/${e.id}`}>
                    {registered.has(e.id) ? 'View registration' : 'View'}
                  </Link>
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
    )

  if (!search) {
    return (
      <>
        <PageHeader
          title="Find events"
          description={events.data ? `${scored.length} open ${scored.length === 1 ? 'event' : 'events'} across ${institutions} ${institutions === 1 ? 'institution' : 'institutions'}` : undefined}
          actions={
            <>
              <Button variant="secondary" asChild>
                <Link to="/saved">
                  <Columns2 /> Compare{savedCount ? ` (${savedCount})` : ''}
                </Link>
              </Button>
              <Button variant="secondary" onClick={() => navigate(`/explore/search?${params.toString()}`)}>
                <SlidersHorizontal /> Tune radar
              </Button>
            </>
          }
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
            <button
              type="button"
              aria-pressed={filters.categories.length === 0}
              onClick={() => set('category', '')}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 text-[13px] font-medium text-text-2',
                filters.categories.length === 0 && 'border-transparent bg-primary-soft text-primary-text',
              )}
            >
              <Sparkles className="size-4" aria-hidden /> For you
            </button>
            {EVENT_CATEGORIES.filter((c) => c !== 'Other').map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={filters.categories.includes(c)}
                onClick={() => set('category', filters.categories.includes(c) ? '' : c)}
                className={cn(
                  'inline-flex h-8 items-center rounded-lg border border-border-strong bg-surface px-3 text-[13px] font-medium text-text-2',
                  filters.categories.includes(c) && 'border-transparent bg-primary-soft text-primary-text',
                )}
              >
                {PLURAL[c] ?? c}
              </button>
            ))}
          </div>
          <ViewToggle view={view} setView={setView} />
        </div>
        {results}
      </>
    )
  }

  return (
    <div className="-mx-4 -my-6 grid min-h-[calc(100vh-56px)] sm:-mx-6 lg:-mx-8 lg:grid-cols-[280px_1fr]">
      <aside aria-label="Filters" className="flex flex-col gap-5 border-r border-border bg-surface p-5">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold">Filters</h2>
          <button type="button" className="text-[13px] font-medium text-primary-text hover:underline" onClick={() => setParams(filters.q ? { q: filters.q } : {}, { replace: true })}>
            Reset all
          </button>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[13px] font-medium">Category</legend>
          {EVENT_CATEGORIES.map((c) => (
            <label key={c} className="flex items-center gap-2.5 text-[13.5px]">
              <input type="checkbox" className="size-[18px] accent-[var(--primary)]" checked={filters.categories.includes(c)} onChange={() => toggleIn('category', filters.categories, c)} />
              {c}
            </label>
          ))}
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[13px] font-medium">Mode</legend>
          {MODES.map((m) => (
            <label key={m} className="flex items-center gap-2.5 text-[13.5px]">
              <input type="checkbox" className="size-[18px] accent-[var(--primary)]" checked={filters.modes.includes(m)} onChange={() => toggleIn('mode', filters.modes, m)} />
              {MODE_LABEL[m]}
            </label>
          ))}
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[13px] font-medium">Eligibility</legend>
          <label className="flex items-center gap-2.5 text-[13.5px]">
            <input type="checkbox" className="size-[18px] accent-[var(--primary)]" checked={filters.myCollege} disabled={!profile?.college_id} onChange={() => set('mine', filters.myCollege ? '' : '1')} />
            At my college
          </label>
          <label className="flex items-center gap-2.5 text-[13.5px]">
            <input type="checkbox" className="size-[18px] accent-[var(--primary)]" checked={filters.teamOnly} onChange={() => set('team', filters.teamOnly ? '' : '1')} />
            Team events
          </label>
          <label className="flex items-center gap-2.5 text-[13.5px]">
            <input type="checkbox" className="size-[18px] accent-[var(--primary)]" checked={filters.includePast} onChange={() => set('past', filters.includePast ? '' : '1')} />
            Include past events
          </label>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[13px] font-medium">Date range</legend>
          <Label htmlFor="from" className="sr-only">From</Label>
          <Input id="from" type="date" value={filters.from} onChange={(e) => set('from', e.target.value)} />
          <Label htmlFor="to" className="sr-only">To</Label>
          <Input id="to" type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => set('to', e.target.value)} />
        </fieldset>
      </aside>

      <section className="flex flex-col gap-4 p-4 sm:p-6 lg:p-8">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            set('q', q.trim())
          }}
          className="flex h-11 items-center gap-2 rounded-lg border border-border-strong bg-surface px-3 focus-within:border-primary focus-within:shadow-[0_0_0_3px_var(--ring)]"
        >
          <Search className="size-4 text-muted-foreground" aria-hidden />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              clearTimeout(timer.current)
              const v = e.target.value
              timer.current = setTimeout(() => set('q', v.trim()), 300)
            }}
            aria-label="Search events"
            placeholder="Search events by name, topic or category"
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground focus-visible:shadow-none"
            autoFocus
          />
          {q && (
            <Button type="button" variant="ghost" size="icon" className="size-7" aria-label="Clear search" onClick={() => { setQ(''); set('q', '') }}>
              <X />
            </Button>
          )}
        </form>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {activeChips.map((c) => (
              <button key={c.key} type="button" onClick={c.clear} className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary-soft px-3 text-[13px] font-medium text-primary-text" aria-label={`Remove filter ${c.label}`}>
                {c.label} <X className="size-3.5" aria-hidden />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 text-[13px] text-muted-foreground">
            {events.data && `${scored.length} ${scored.length === 1 ? 'result' : 'results'}`}
            <label className="flex items-center gap-2">
              Sort by
              <Select value={filters.sort} onChange={(e) => set('sort', e.target.value === 'match' ? '' : (e.target.value as RadarSort))} className="h-9 w-36">
                <option value="match">Best match</option>
                <option value="soonest">Soonest</option>
                <option value="newest">Newest</option>
              </Select>
            </label>
            <ViewToggle view={view} setView={setView} />
          </div>
        </div>
        {results}
      </section>
    </div>
  )
}

function ViewToggle({ view, setView }: { view: 'grid' | 'list'; setView: (v: 'grid' | 'list') => void }) {
  return (
    <Segmented
      label="Layout"
      value={view}
      onChange={setView}
      options={[
        { value: 'grid', label: 'Grid' },
        { value: 'list', label: 'List' },
      ]}
    />
  )
}

export function ExploreSearch() {
  usePageCrumb('Search')
  return <Explore search />
}
