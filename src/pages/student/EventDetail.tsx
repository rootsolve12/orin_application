import { useState } from 'react'
import { formatFee } from '@/features/payments/money'
import { BadgeCheck, Bookmark, BookmarkCheck, CalendarDays, Eye, Mail, MapPin, Megaphone, Phone, SearchX, Trophy, Users } from 'lucide-react'
import { useParams, Link } from 'react-router'
import { useAuth } from '@/auth/useAuth'
import { EmptyState } from '@/components/EmptyState'
import { Markdown } from '@/components/Markdown'
import { usePageCrumb } from '@/layouts/crumbs'
import { useAnnouncements } from '@/features/workspace/api'
import { StatusBadge } from '@/components/StatusBadge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  useColleges,
  useEvent,
  useOrganizerProfile,
  useRegistrationCounts,
  useRounds,
  useToggleWatch,
  useTrackView,
  useWatchlist,
} from '@/features/events/api'
import { EventBanner } from '@/features/events/EventCard'
import { RegistrationPanel } from '@/features/events/RegistrationPanel'
import { ReportEventButton } from '@/features/admin/ReportEventButton'
import { RoundTimeline } from '@/features/events/RoundTimeline'
import { MODE_LABEL, teamLabel } from '@/features/events/registration'
import { formatDateTime, formatRange, relative } from '@/lib/dates'
import type { OrinEvent } from '@/lib/database.types'

function WatchButton({ eventId }: { eventId: string }) {
  const { session } = useAuth()
  const watchlist = useWatchlist()
  const toggle = useToggleWatch(eventId)
  if (!session) return null
  const watching = Boolean(watchlist.data?.some((w) => w.event_id === eventId))
  return (
    <Button variant="secondary" disabled={toggle.isPending || watchlist.isPending} onClick={() => toggle.mutate(watching)}>
      {watching ? <BookmarkCheck /> : <Bookmark />}
      {watching ? 'Saved' : 'Save'}
    </Button>
  )
}

function tabsFor(event: OrinEvent) {
  const d = event.details ?? {}
  return [
    { value: 'rounds', label: 'Rounds', show: true },
    { value: 'overview', label: 'Overview', show: true },
    { value: 'tracks', label: 'Theme & Tracks', show: event.theme_tracks.length > 0 },
    { value: 'details', label: 'Details', show: Boolean(d.eligibility || d.rules || d.schedule || d.faqs?.length) },
    { value: 'gallery', label: 'Gallery', show: event.gallery.length > 0 },
    { value: 'contacts', label: 'Contacts', show: event.contacts.length > 0 },
    { value: 'rewards', label: 'Rewards', show: event.rewards.length > 0 },
    { value: 'host', label: 'About Host', show: Boolean(event.about_host) },
  ].filter((t) => t.show)
}

export function EventDetail() {
  const { eventId } = useParams()
  const event = useEvent(eventId)
  const rounds = useRounds(eventId)
  const [now] = useState(() => Date.now())
  const colleges = useColleges()
  const organizer = useOrganizerProfile(event.data?.created_by)
  const counts = useRegistrationCounts(eventId ? [eventId] : undefined)
  useTrackView(event.data)
  const announcements = useAnnouncements(eventId)
  usePageCrumb(event.data?.title ?? 'Event')

  if (event.isPending) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  }
  if (!event.data) {
    return (
      <EmptyState
        icon={SearchX}
        title="This event doesn’t exist or isn’t public yet."
        action={
          <Button asChild size="sm">
            <Link to="/explore">Explore events</Link>
          </Button>
        }
      />
    )
  }

  const e = event.data
  const college = colleges.data?.get(e.college_id)
  const tabs = tabsFor(e)
  const d = e.details ?? {}

  return (
    <article className="flex flex-col gap-6">
      <EventBanner event={e} className="-mx-4 -mt-6 min-h-[200px] sm:-mx-6 lg:-mx-8">
        <span aria-hidden className="absolute top-14 right-14 hidden size-3.5 rounded-full bg-white/85 sm:block" />
        <div className="relative z-10 flex min-h-[200px] flex-col justify-end gap-3 px-4 py-7 text-white sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={e.status} className="bg-white/95" />
            {e.category && <span className="inline-flex h-[22px] items-center rounded-full bg-white/15 px-2 text-xs font-medium">{e.category}</span>}
            {e.view_count > 0 && (
              <span className="inline-flex h-[22px] items-center gap-1 rounded-full bg-white/15 px-2 text-xs font-medium">
                <Eye className="size-3.5" aria-hidden /> {e.view_count.toLocaleString()} views
              </span>
            )}
          </div>
          <h1 className="text-[32px] leading-10 font-semibold tracking-[-.025em] sm:text-[36px]">{e.title}</h1>
          <p className="max-w-3xl text-[15px] text-white/85">
            {e.summary && `${e.summary} · `}
            <Link to={`/organizers/${e.created_by}`} className="underline-offset-2 hover:underline">
              Hosted by {organizer.data?.club_name ?? 'the organizer'}
            </Link>
            {college && ` · ${college.name}`}
          </p>
          <dl className="flex flex-wrap gap-x-6 gap-y-2 text-[13.5px]">
            <div>
              <dt className="inline text-white/70">Registration closes </dt>
              <dd className="inline font-semibold">{e.registration_closes_at ? formatDateTime(e.registration_closes_at) : 'No deadline set'}</dd>
            </div>
            <div>
              <dt className="inline text-white/70">Team size </dt>
              <dd className="inline font-semibold">{teamLabel(e)}</dd>
            </div>
            <div>
              <dt className="inline text-white/70">Entry </dt>
              <dd className="inline font-semibold">{e.fee_amount ? formatFee(e.fee_amount) : 'Free'}</dd>
            </div>
          </dl>
          <div>
            <a
              href="#register"
              className="inline-flex h-10 items-center rounded-full bg-white px-5 text-sm font-semibold text-[#14131f] shadow-[var(--shadow-2)] hover:bg-white/90"
            >
              {e.registration_closes_at && new Date(e.registration_closes_at).getTime() < now ? 'Registration closed' : 'Register for this event'}
            </a>
          </div>
        </div>
      </EventBanner>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Tabs defaultValue="rounds">
            <TabsList className="sticky top-2 z-10 h-auto w-fit max-w-full gap-1 rounded-full border border-border bg-surface/95 p-1 shadow-[var(--shadow-2)] backdrop-blur">
              {tabs.map((t) => (
                <TabsTrigger
                  key={t.value}
                  value={t.value}
                  className="mb-0 h-9 rounded-full border-b-0 px-4 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
                >
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="overview">
              {e.about_text ? (
                <Markdown>{e.about_text}</Markdown>
              ) : (
                <p className="text-sm text-muted-foreground">The organizers haven’t added a description yet.</p>
              )}
            </TabsContent>

            <TabsContent value="rounds">
              <RoundTimeline rounds={rounds.data} />
            </TabsContent>

            <TabsContent value="tracks">
              <div className="grid gap-4 sm:grid-cols-2">
                {e.theme_tracks.map((t, i) => (
                  <Card key={i} className="overflow-hidden">
                    {t.image_url && <img src={t.image_url} alt="" className="h-32 w-full object-cover" loading="lazy" />}
                    <div className="p-4">
                      <h3 className="font-semibold">{t.title}</h3>
                      <Markdown className="mt-1 text-muted-foreground">{t.description}</Markdown>
                    </div>
                  </Card>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="details" className="flex flex-col gap-6">
              {d.eligibility && (
                <section>
                  <h3 className="mb-2 font-semibold">Eligibility</h3>
                  <Markdown>{d.eligibility}</Markdown>
                </section>
              )}
              {d.rules && (
                <section>
                  <h3 className="mb-2 font-semibold">Rules</h3>
                  <Markdown>{d.rules}</Markdown>
                </section>
              )}
              {d.schedule && (
                <section>
                  <h3 className="mb-2 font-semibold">Schedule</h3>
                  <Markdown>{d.schedule}</Markdown>
                </section>
              )}
              {d.faqs && d.faqs.length > 0 && (
                <section>
                  <h3 className="mb-2 font-semibold">FAQs</h3>
                  <dl className="flex flex-col gap-3">
                    {d.faqs.map((f, i) => (
                      <div key={i}>
                        <dt className="font-medium">{f.question}</dt>
                        <dd>
                          <Markdown className="text-muted-foreground">{f.answer}</Markdown>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
            </TabsContent>

            <TabsContent value="gallery">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {e.gallery.map((g, i) => (
                  <figure key={i} className="overflow-hidden rounded-lg border border-border">
                    <img src={g.url} alt={g.caption ?? ''} className="aspect-video w-full object-cover" loading="lazy" />
                    {g.caption && <figcaption className="p-2 text-xs text-muted-foreground">{g.caption}</figcaption>}
                  </figure>
                ))}
              </div>
            </TabsContent>

            <TabsContent value="contacts">
              <ul className="grid gap-3 sm:grid-cols-2">
                {e.contacts.map((c, i) => (
                  <li key={i} className="rounded-lg border border-border bg-surface p-4 text-sm">
                    <p className="font-medium">{c.name}</p>
                    {c.role && <p className="text-xs text-muted-foreground">{c.role}</p>}
                    <div className="mt-2 flex flex-col gap-1">
                      {c.email && (
                        <a href={`mailto:${c.email}`} className="flex items-center gap-2 text-primary hover:underline">
                          <Mail className="size-3.5" aria-hidden /> {c.email}
                        </a>
                      )}
                      {c.phone && (
                        <a href={`tel:${c.phone}`} className="flex items-center gap-2 text-primary hover:underline">
                          <Phone className="size-3.5" aria-hidden /> {c.phone}
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </TabsContent>

            <TabsContent value="rewards">
              <ul className="grid gap-3 sm:grid-cols-2">
                {e.rewards.map((r, i) => (
                  <li key={i} className="rounded-lg border border-border bg-surface p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-semibold">{r.title}</p>
                      {r.amount && <p className="text-sm font-semibold text-primary">{r.amount}</p>}
                    </div>
                    <Markdown className="mt-1 text-muted-foreground">{r.description}</Markdown>
                  </li>
                ))}
              </ul>
            </TabsContent>

            <TabsContent value="host">
              <Markdown>{e.about_host}</Markdown>
            </TabsContent>
          </Tabs>

          {announcements.data && announcements.data.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Latest announcements</CardTitle>
              </CardHeader>
              <ul className="divide-y divide-divider">
                {announcements.data.slice(0, 3).map((a) => (
                  <li key={a.id} className="flex gap-3 px-4 py-3.5">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary-soft text-primary-text">
                      <Megaphone className="size-[18px]" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13.5px] font-semibold">{a.title}</p>
                      {a.body && <Markdown className="line-clamp-2 text-[13px] text-text-2">{a.body}</Markdown>}
                      <p className="text-xs text-muted-foreground">{relative(a.created_at)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
          <Card id="register" className="flex scroll-mt-24 flex-col gap-3 p-4">
            <h2 className="text-[13px] text-muted-foreground">Your registration</h2>
            <RegistrationPanel event={e} />
          </Card>
          <div className="flex gap-2">
            <WatchButton eventId={e.id} />
            <ReportEventButton eventId={e.id} />
          </div>
          <Card className="divide-y divide-divider">
            {[
              { icon: CalendarDays, title: formatRange(e.starts_at, e.ends_at), sub: e.registration_closes_at ? `Registration closes ${formatDateTime(e.registration_closes_at)}` : undefined },
              { icon: MapPin, title: e.venue || MODE_LABEL[e.mode], sub: e.venue ? MODE_LABEL[e.mode] : undefined },
              {
                icon: Users,
                title: counts.data ? `${counts.data.get(e.id) ?? 0} registered` : teamLabel(e),
                sub: [teamLabel(e), e.capacity ? `${e.capacity} capacity` : null, e.fee_amount ? formatFee(e.fee_amount) : 'Free'].filter(Boolean).join(' · '),
              },
              ...(e.rewards.length ? [{ icon: Trophy, title: e.rewards[0].amount ? `${e.rewards[0].amount} · ${e.rewards[0].title}` : e.rewards[0].title, sub: e.rewards.length > 1 ? `Plus ${e.rewards.length - 1} more ${e.rewards.length === 2 ? 'reward' : 'rewards'}` : undefined }] : []),
              ...(college ? [{ icon: BadgeCheck, title: 'Approved by the institution', sub: college.name }] : []),
            ].map((f) => (
              <div key={f.title} className="flex items-start gap-3 px-4 py-3.5">
                <f.icon className="mt-0.5 size-[18px] shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold">{f.title}</p>
                  {f.sub && <p className="text-xs text-muted-foreground">{f.sub}</p>}
                </div>
              </div>
            ))}
          </Card>
        </aside>
      </div>
    </article>
  )
}
