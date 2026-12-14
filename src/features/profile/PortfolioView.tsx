import { Award, BadgeCheck, CalendarCheck, Check, ExternalLink, GraduationCap, Link2, MapPin, Medal, Sparkles, Trophy } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { IconSwap } from '@/components/motion/IconSwap'
import { PopNumber } from '@/components/motion/PopNumber'
import { Tilt } from '@/components/motion/Tilt'
import { Button } from '@/components/ui/button'
import { Segmented } from '@/components/ui/segmented'
import { KIND_LABEL } from '@/features/achievements/api'
import { bannerClass } from '@/lib/banner'
import type { PublicPortfolio } from '@/lib/database.types'
import { formatDate } from '@/lib/dates'
import { cn } from '@/lib/utils'
import { FadeImage } from '@/components/FadeImage'
import { Avatar } from './Avatar'
import { THEMES, portfolioPath, resultLabel } from './portfolio'

type Props = {
  data: PublicPortfolio
  compact?: boolean
  action?: React.ReactNode
  /** Skills backed by a certificate. Only known for the owner's own view, so visitors see plain chips. */
  verified?: ReadonlySet<string>
}

const SECTIONS = [
  { id: 'pf-work', label: 'Work' },
  { id: 'pf-skills', label: 'Skills' },
  { id: 'pf-certs', label: 'Certificates' },
  { id: 'pf-wins', label: 'Achievements' },
] as const

/** A portfolio as visitors see it. Also the live preview in the portfolio editor. */
export function PortfolioView({ data, compact = false, action, verified }: Props) {
  const theme = THEMES[data.settings.theme]
  const s = data.settings
  const [filter, setFilter] = useState<'all' | 'wins'>('all')
  const [copied, setCopied] = useState(false)
  const featured = data.events.filter((e) => e.featured)
  const ordered = [...(featured.length ? featured : []), ...data.events.filter((e) => !featured.includes(e))]
  const wins = data.events.filter((e) => e.awards.length > 0)
  const shown = (filter === 'wins' ? ordered.filter((e) => e.awards.length > 0) : ordered).slice(0, compact ? 3 : undefined)
  const showWork = s.show_events && data.events.length > 0
  const showSkills = s.show_skills && data.skills.length > 0
  const showCerts = s.show_certificates && data.certificates.length > 0
  const showAch = s.show_certificates && !compact && data.achievements.length > 0
  const sections = SECTIONS.filter((x) => ({ 'pf-work': showWork, 'pf-skills': showSkills, 'pf-certs': showCerts, 'pf-wins': showAch })[x.id])
  const stats = [
    { n: data.stats.events, label: 'Events', icon: CalendarCheck, tint: 'bg-primary-soft text-primary-text' },
    { n: data.stats.podiums, label: 'Podiums', icon: Medal, tint: 'bg-warning-soft text-warning' },
    ...(s.show_skills ? [{ n: data.stats.skills, label: 'Skills', icon: Sparkles, tint: 'bg-success-soft text-success' }] : []),
    ...(s.show_certificates ? [{ n: data.stats.certificates, label: 'Certificates', icon: Award, tint: 'bg-sunken text-text-2' }] : []),
  ]

  const share = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${portfolioPath(data)}`)
    } catch {
      toast.error('Couldn’t copy the link')
      return
    }
    toast.success('Portfolio link copied')
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }
  const jump = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })

  return (
    <article className="overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface">
      <div className={cn('relative overflow-hidden', compact ? 'h-[120px]' : 'h-[150px]')} style={{ background: theme.cover }}>
        <div className="absolute -top-16 -right-10 size-56 rounded-full bg-white/15 blur-2xl" aria-hidden />
        <div className="absolute -bottom-20 left-1/4 size-64 rounded-full bg-white/10 blur-3xl" aria-hidden />
        <div className="absolute top-6 right-[18%] size-3 rounded-full bg-white/60" aria-hidden />
        <div className="absolute right-[30%] bottom-10 size-2 rounded-full bg-white/50" aria-hidden />
      </div>
      <div className={cn('grid gap-6 pb-8', compact ? 'px-5' : 'px-6 sm:px-10')}>
        <div className="flex flex-wrap items-end gap-4">
          {/* Its own stacking layer, so the cover above never paints over the overlapping half. */}
          <div className="relative z-[1] -mt-14 shrink-0">
            <Avatar
              name={data.full_name}
              url={data.avatar_url}
              className={cn('border-4 border-surface shadow-[var(--shadow-2)]', compact ? 'size-[88px] text-3xl' : 'size-[128px] text-5xl')}
            />
          </div>
          <div className="min-w-0 flex-1 pt-3">
            <h1 className={cn('font-semibold tracking-[-0.02em]', compact ? 'text-xl' : 'text-[32px] leading-tight')}>{data.full_name || 'Orin member'}</h1>
            {data.headline && <p className={cn('text-text-2', compact ? 'text-sm' : 'text-base')}>{data.headline}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            {!compact && (
              <Button type="button" variant="secondary" size="sm" onClick={() => void share()}>
                <IconSwap on={copied} from={<Link2 />} to={<Check />} /> Copy link
              </Button>
            )}
            {action}
          </div>
        </div>

        <div className="-mt-2 flex flex-wrap gap-2 text-[13px]">
          {data.college && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sunken px-3 py-1 text-text-2">
              <GraduationCap className="size-4" aria-hidden /> {data.college}
            </span>
          )}
          {data.city && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-sunken px-3 py-1 text-text-2">
              <MapPin className="size-4" aria-hidden /> {data.city}
            </span>
          )}
        </div>

        {data.bio && <p className="max-w-3xl text-[15px] leading-relaxed whitespace-pre-line">{data.bio}</p>}

        <div className={cn('grid gap-3', stats.length === 4 ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3')}>
          {stats.map((st) => (
            <Tilt key={st.label} max={6} className="flex items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3.5 hover:shadow-[var(--shadow-2)]">
              <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', st.tint)}>
                <st.icon className="size-5" aria-hidden />
              </span>
              <span>
                <span className="block text-2xl leading-none font-semibold"><PopNumber value={st.n} /></span>
                <span className="text-[13px] text-text-2">{st.label}</span>
              </span>
            </Tilt>
          ))}
        </div>

        {!compact && sections.length > 1 && (
          <nav aria-label="Portfolio sections" className="sticky top-0 z-10 -mx-1 flex gap-1.5 overflow-x-auto bg-surface/90 px-1 py-2 backdrop-blur">
            {sections.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => jump(x.id)}
                className="rounded-full border border-border px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap text-text-2 outline-none hover:border-primary hover:text-primary-text focus-visible:shadow-[0_0_0_3px_var(--ring)]"
              >
                {x.label}
              </button>
            ))}
          </nav>
        )}

        {showWork && (
          <section id="pf-work" className="grid scroll-mt-14 gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Work and events</h2>
              {wins.length > 0 && !compact && (
                <Segmented
                  label="Filter events"
                  value={filter}
                  onChange={setFilter}
                  options={[
                    { value: 'all', label: `All ${data.events.length}` },
                    { value: 'wins', label: `Wins ${wins.length}` },
                  ]}
                />
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {shown.map((e, i) => (
                <article
                  key={e.event_id}
                  className={cn(
                    'group relative overflow-hidden rounded-2xl border border-border transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-2)]',
                    i === 0 && !compact && filter === 'all' && 'sm:col-span-2 sm:grid sm:grid-cols-[1.1fr_1fr]',
                  )}
                >
                  <div className={cn('relative h-[110px] sm:h-auto sm:min-h-[110px]', !e.image_url && bannerClass(e.event_id))}>
                    {e.image_url && <FadeImage src={e.image_url} alt="" className="absolute inset-0 size-full object-cover" />}
                    {e.awards.length > 0 && (
                      <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-surface/95 px-2.5 py-1 text-xs font-semibold text-warning">
                        <Trophy className="size-3.5" aria-hidden /> {resultLabel(e)}
                      </span>
                    )}
                  </div>
                  <div className="grid gap-1 px-4 py-3.5">
                    {/* The title link covers the card; the project link sits above it so both stay clickable. */}
                    <Link to={`/events/${e.event_id}`} className="font-semibold outline-none after:absolute after:inset-0 group-hover:text-primary-text focus-visible:underline">
                      {e.title}
                    </Link>
                    <div className="text-[13px] text-text-2">
                      {e.college} · {resultLabel(e)}
                    </div>
                    {e.summary && <p className="line-clamp-3 text-sm">{e.summary}</p>}
                    {e.link && (
                      <a
                        href={e.link}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="relative z-10 inline-flex w-fit items-center gap-1 text-[13px] font-medium text-primary-text hover:underline"
                      >
                        <ExternalLink className="size-3.5" aria-hidden /> {linkLabel(e.link)}
                      </a>
                    )}
                  </div>
                </article>
              ))}
              {shown.length === 0 && <p className="text-sm text-text-2">No wins to show yet.</p>}
            </div>
          </section>
        )}

        {showSkills && (
          <section id="pf-skills" className="grid scroll-mt-14 gap-3">
            <h2 className="text-lg font-semibold">Skills</h2>
            <div className="flex flex-wrap gap-2">
              {data.skills.map((sk) => {
                const ok = verified?.has(sk.toLowerCase()) ?? false
                return (
                  <span
                    key={sk}
                    title={ok ? 'Verified by a certificate from an event' : undefined}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-transform hover:scale-105',
                      ok ? 'bg-success-soft text-success' : 'bg-primary-soft text-primary-text',
                    )}
                  >
                    {ok ? <BadgeCheck className="size-4" aria-label="Verified" /> : <Sparkles className="size-3.5" aria-hidden />} {sk}
                  </span>
                )
              })}
            </div>
            {verified && verified.size > 0 && <p className="text-xs text-text-2">Green skills are verified by certificates from events you completed.</p>}
          </section>
        )}

        {showCerts && (
          <section id="pf-certs" className="grid scroll-mt-14 gap-3">
            <h2 className="text-lg font-semibold">Certificates</h2>
            <div className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 pb-2">
              {data.certificates.slice(0, compact ? 4 : undefined).map((c) => (
                <Link
                  key={c.code}
                  to={`/verify/${c.code}`}
                  className="group relative w-[250px] shrink-0 snap-start overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-warning-soft to-surface p-4 transition-all hover:-translate-y-1 hover:shadow-[var(--shadow-2)]"
                >
                  <Award className="size-7 text-warning" aria-hidden />
                  <span className="mt-3 block truncate font-semibold group-hover:text-primary-text">{c.event_title}</span>
                  <span className="block text-xs text-text-2">{c.title}</span>
                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-success">
                    <BadgeCheck className="size-3.5" aria-hidden /> Verified on Orin
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {showAch && (
          <section id="pf-wins" className="grid scroll-mt-14 gap-3">
            <h2 className="text-lg font-semibold">Achievements</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {data.achievements.map((a, i) => (
                <li key={i} className="flex items-start gap-3 rounded-2xl border border-border px-4 py-3.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-warning-soft text-warning">
                    <Trophy className="size-5" aria-hidden />
                  </span>
                  <span className="min-w-0 text-sm">
                    <span className="block font-medium">{a.title}</span>
                    <span className="block text-xs text-text-2">
                      {[KIND_LABEL[a.kind], a.issuer, a.achieved_on ? formatDate(a.achieved_on) : null].filter(Boolean).join(' · ')} · Verified by their college
                    </span>
                    {a.link && (
                      <a href={a.link} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-primary-text hover:underline">
                        See proof
                      </a>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {!showWork && !showSkills && !showCerts && !showAch && (
          <p className="rounded-2xl border border-dashed border-border px-5 py-8 text-center text-sm text-text-2">
            Events, skills and certificates appear here as they are earned.
          </p>
        )}
      </div>
    </article>
  )
}

/** "View on GitHub" for GitHub links, otherwise "View project". */
function linkLabel(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '') === 'github.com' ? 'View on GitHub' : 'View project'
  } catch {
    return 'View project'
  }
}
