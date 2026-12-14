import { formatDate, formatRange } from '@/lib/dates'
import type { OrinEvent } from '@/lib/database.types'

export type CompareCell = { text: string; emphasis?: boolean; urgent?: boolean }
export type CompareRow = { label: string; values: CompareCell[]; differs: boolean }

const MODE = { online: 'Online', offline: 'On campus', hybrid: 'Hybrid' } as const

export function teamSize(e: Pick<OrinEvent, 'team_min' | 'team_max'>): string {
  if (e.team_max <= 1) return 'Solo'
  if (e.team_min <= 1) return `Solo or up to ${e.team_max}`
  return e.team_min === e.team_max ? `Teams of ${e.team_max}` : `${e.team_min}–${e.team_max}`
}

function closes(iso: string | null, now: Date): CompareCell {
  if (!iso) return { text: 'Not set' }
  const days = Math.ceil((new Date(iso).getTime() - now.getTime()) / 86_400_000)
  if (days < 0) return { text: `Closed ${formatDate(iso)}` }
  return { text: days <= 7 ? `${formatDate(iso)} · ${days} ${days === 1 ? 'day' : 'days'}` : formatDate(iso), urgent: days <= 7 }
}

/** Rows of the comparison table, built only from what organizers actually entered. */
export function compareRows(events: OrinEvent[], now = new Date()): CompareRow[] {
  const rows: Omit<CompareRow, 'differs'>[] = [
    { label: 'Dates', values: events.map((e) => ({ text: formatRange(e.starts_at, e.ends_at) })) },
    { label: 'Mode', values: events.map((e) => ({ text: [MODE[e.mode], e.venue].filter(Boolean).join(' · ') })) },
    { label: 'Team size', values: events.map((e) => ({ text: teamSize(e) })) },
    { label: 'Capacity', values: events.map((e) => ({ text: e.capacity ? `${e.capacity} spots` : 'No limit' })) },
    {
      label: 'Rewards',
      values: events.map((e) => ({
        text: e.rewards.length ? e.rewards.map((r) => (r.amount ? `${r.title} · ${r.amount}` : r.title)).join(', ') : 'None listed',
        emphasis: e.rewards.length > 0,
      })),
    },
    { label: 'Registration closes', values: events.map((e) => closes(e.registration_closes_at, now)) },
    { label: 'Tracks', values: events.map((e) => ({ text: e.theme_tracks.map((t) => t.title).join(', ') || 'Open theme' })) },
  ]
  return rows.map((r) => ({ ...r, differs: new Set(r.values.map((v) => v.text)).size > 1 }))
}

/** The first event I'm registered for whose dates overlap this one. */
export function scheduleClash<T extends Pick<OrinEvent, 'starts_at' | 'ends_at'>>(event: T, mine: T[]): T | undefined {
  if (!event.starts_at) return undefined
  const start = new Date(event.starts_at).getTime()
  const end = new Date(event.ends_at ?? event.starts_at).getTime()
  return mine.find((m) => {
    if (!m.starts_at) return false
    const ms = new Date(m.starts_at).getTime()
    const me = new Date(m.ends_at ?? m.starts_at).getTime()
    return ms <= end && me >= start
  })
}
