import { addDays, differenceInCalendarDays, endOfMonth, endOfWeek, format, isSameDay, startOfDay, startOfMonth, startOfWeek } from 'date-fns'

export type CalKind = 'deadline' | 'mine' | 'saved'

export type CalItem = {
  key: string
  title: string
  start: Date
  end: Date
  kind: CalKind
  /** Where clicking the item goes. */
  href: string
}

export const KIND_LABEL: Record<CalKind, string> = {
  deadline: 'Deadlines',
  mine: 'My events',
  saved: 'Saved events',
}

type EventLike = { id: string; title: string; starts_at: string | null; ends_at: string | null }
type RoundLike = { id: string; event_id: string; name: string; ends_at: string | null }

/**
 * Turns my registered events, saved events and round deadlines into calendar items.
 * An event I'm registered for and also saved shows once, as mine.
 */
export function buildCalendarItems(input: {
  mine: EventLike[]
  saved: EventLike[]
  rounds: RoundLike[]
}): CalItem[] {
  const items: CalItem[] = []
  const mineIds = new Set(input.mine.map((e) => e.id))
  const titleOf = new Map(input.mine.map((e) => [e.id, e.title]))
  const push = (e: EventLike, kind: CalKind) => {
    if (!e.starts_at) return
    const start = new Date(e.starts_at)
    const end = e.ends_at ? new Date(e.ends_at) : start
    items.push({ key: `${kind}-${e.id}`, title: e.title, start, end: end < start ? start : end, kind, href: `/events/${e.id}` })
  }
  input.mine.forEach((e) => push(e, 'mine'))
  input.saved.filter((e) => !mineIds.has(e.id)).forEach((e) => push(e, 'saved'))
  for (const r of input.rounds) {
    if (!r.ends_at) continue
    const due = new Date(r.ends_at)
    const event = titleOf.get(r.event_id)
    items.push({
      key: `deadline-${r.id}`,
      title: event ? `${r.name} due · ${event}` : `${r.name} due`,
      start: due,
      end: due,
      kind: 'deadline',
      href: `/events/${r.event_id}/workspace`,
    })
  }
  return items.sort((a, b) => a.start.getTime() - b.start.getTime())
}

/** Whether an item touches a day. Multi-day events show on each day they run. */
export function onDay(item: CalItem, day: Date) {
  const d = startOfDay(day)
  return startOfDay(item.start) <= d && d <= startOfDay(item.end)
}

export function itemsOn(items: CalItem[], day: Date) {
  return items.filter((i) => onDay(i, day))
}

/** The days shown in a month grid: whole weeks, Monday first, always 6 rows so the grid doesn't jump. */
export function monthGrid(month: Date): Date[] {
  const first = startOfWeek(startOfMonth(month), { weekStartsOn: 1 })
  const last = endOfWeek(endOfMonth(month), { weekStartsOn: 1 })
  const count = Math.max(42, differenceInCalendarDays(last, first) + 1)
  return Array.from({ length: count }, (_, i) => addDays(first, i))
}

export function weekDays(day: Date): Date[] {
  const first = startOfWeek(day, { weekStartsOn: 1 })
  return Array.from({ length: 7 }, (_, i) => addDays(first, i))
}

/** Upcoming items grouped by day, for the agenda view. */
export function agenda(items: CalItem[], from: Date, days = 60) {
  const groups: { day: Date; items: CalItem[] }[] = []
  for (let i = 0; i < days; i++) {
    const day = addDays(startOfDay(from), i)
    const today = items.filter((it) => (i === 0 ? onDay(it, day) : isSameDay(it.start, day)))
    if (today.length) groups.push({ day, items: today })
  }
  return groups
}

const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const icsText = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n')

/** An iCalendar file any calendar app (Google, Apple, Outlook) can import. */
export function toICS(items: CalItem[], origin: string, now = new Date()) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Orin//Calendar//EN', 'CALSCALE:GREGORIAN']
  for (const i of items) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${i.key}@orin`,
      `DTSTAMP:${icsDate(now)}`,
      `DTSTART:${icsDate(i.start)}`,
      `DTEND:${icsDate(i.end > i.start ? i.end : new Date(i.start.getTime() + 60 * 60 * 1000))}`,
      `SUMMARY:${icsText(i.title)}`,
      `URL:${origin}${i.href}`,
      `CATEGORIES:${KIND_LABEL[i.kind]}`,
      'END:VEVENT',
    )
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

export const monthTitle = (d: Date) => format(d, 'MMMM yyyy')
