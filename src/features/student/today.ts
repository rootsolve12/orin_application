import type { OrinEvent, Round } from '@/lib/database.types'

export type WeekItem = { key: string; at: string; title: string; sub: string; to: string; tone: 'deadline' | 'event' }

/** What lands in the next 7 days: round deadlines and events I'm in that start. */
export function thisWeek(rounds: Round[], events: Map<string, OrinEvent>, myEventIds: string[], now = new Date()): WeekItem[] {
  const end = now.getTime() + 7 * 86_400_000
  const within = (iso: string | null) => Boolean(iso && new Date(iso).getTime() >= now.getTime() && new Date(iso).getTime() <= end)
  const items: WeekItem[] = []
  for (const r of rounds) {
    if (!within(r.ends_at)) continue
    const e = events.get(r.event_id)
    items.push({ key: `r-${r.id}`, at: r.ends_at!, title: `${e?.title ?? 'Event'} · ${r.name} deadline`, sub: 'Submit from your event workspace', to: `/events/${r.event_id}/workspace`, tone: 'deadline' })
  }
  for (const id of myEventIds) {
    const e = events.get(id)
    if (!e || !within(e.starts_at)) continue
    items.push({ key: `e-${id}`, at: e.starts_at!, title: `${e.title} starts`, sub: e.venue || 'Online', to: `/events/${id}`, tone: 'event' })
  }
  return items.sort((a, b) => a.at.localeCompare(b.at))
}

export function greeting(now = new Date()): string {
  const h = now.getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export function countdown(iso: string, now = new Date()): { days: number; hours: number; minutes: number } {
  const ms = Math.max(0, new Date(iso).getTime() - now.getTime())
  return { days: Math.floor(ms / 86_400_000), hours: Math.floor((ms % 86_400_000) / 3_600_000), minutes: Math.floor((ms % 3_600_000) / 60_000) }
}

/** A round's place among all rounds of its event, ordered by deadline (rounds without one last, then by position). */
export function roundPlace(all: Round[], roundId: string): { index: number; total: number } | undefined {
  const ordered = [...all].sort((a, b) => {
    if (a.ends_at && b.ends_at && a.ends_at !== b.ends_at) return a.ends_at.localeCompare(b.ends_at)
    if (Boolean(a.ends_at) !== Boolean(b.ends_at)) return a.ends_at ? -1 : 1
    return a.position - b.position
  })
  const i = ordered.findIndex((r) => r.id === roundId)
  return i < 0 ? undefined : { index: i + 1, total: ordered.length }
}

const HONORIFICS = new Set(['mr', 'mrs', 'ms', 'miss', 'dr', 'prof', 'sri', 'smt', 'shri'])

/** The name to greet someone by: skips initials ("K. Hitesh", "A.B. Rao") and honorifics, and tames ALL-CAPS names. */
export function greetingName(fullName: string | null | undefined): string | undefined {
  const parts = (fullName ?? '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return undefined
  // A real name is two or more letters with no dots inside it; a trailing dot alone still marks an abbreviation.
  const isName = (p: string) => /^[\p{L}'’-]{2,}$/u.test(p) && !HONORIFICS.has(p.toLowerCase())
  const name = parts.find(isName) ?? parts[0]
  return name.length > 1 && name === name.toUpperCase() && name !== name.toLowerCase()
    ? name.charAt(0) + name.slice(1).toLowerCase()
    : name
}
