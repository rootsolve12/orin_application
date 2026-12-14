import { format, formatDistanceToNowStrict, isSameDay } from 'date-fns'

export function formatDate(iso: string | null | undefined): string {
  return iso ? format(new Date(iso), 'd MMM yyyy') : 'Date to be announced'
}

export function formatDateTime(iso: string | null | undefined): string {
  return iso ? format(new Date(iso), 'd MMM yyyy, h:mm a') : 'To be announced'
}

export function formatRange(start: string | null, end: string | null): string {
  if (!start) return 'Dates to be announced'
  if (!end) return formatDate(start)
  const s = new Date(start)
  const e = new Date(end)
  if (isSameDay(s, e)) return `${format(s, 'd MMM yyyy, h:mm a')} – ${format(e, 'h:mm a')}`
  if (s.getFullYear() === e.getFullYear()) return `${format(s, 'd MMM')} – ${format(e, 'd MMM yyyy')}`
  return `${formatDate(start)} – ${formatDate(end)}`
}

/** "in 3 days" / "2 hours ago" */
export function relative(iso: string): string {
  return formatDistanceToNowStrict(new Date(iso), { addSuffix: true })
}
