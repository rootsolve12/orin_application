import type { OrinEvent } from '@/lib/database.types'

export type RegistrationWindow =
  | { open: true }
  | { open: false; reason: 'not_published' | 'not_yet' | 'closed'; opensAt?: string }

/** Mirrors assert_registration_open in the database, for showing the right button. */
export function registrationWindow(
  event: Pick<OrinEvent, 'status' | 'registration_opens_at' | 'registration_closes_at'>,
  now: Date = new Date(),
): RegistrationWindow {
  if (event.status !== 'published') {
    const over = ['registration_closed', 'in_progress', 'completed', 'archived'].includes(event.status)
    return { open: false, reason: over ? 'closed' : 'not_published' }
  }
  if (event.registration_opens_at && new Date(event.registration_opens_at) > now)
    return { open: false, reason: 'not_yet', opensAt: event.registration_opens_at }
  if (event.registration_closes_at && new Date(event.registration_closes_at) <= now) {
    return { open: false, reason: 'closed' }
  }
  return { open: true }
}

export function teamLabel(event: Pick<OrinEvent, 'team_min' | 'team_max'>): string {
  if (event.team_max <= 1) return 'Individual'
  if (event.team_min === event.team_max) return `Teams of ${event.team_min}`
  return `Teams of ${event.team_min}–${event.team_max}`
}

export const MODE_LABEL = { online: 'Online', offline: 'In person', hybrid: 'Hybrid' } as const

/** Statuses a student can browse in Explore. */
export const DISCOVERABLE = ['published', 'registration_closed', 'in_progress', 'completed'] as const

const DAY = 24 * 60 * 60 * 1000

/** A true, short note on how soon registration closes. Only shown in the last three days; never invented. */
export function closingNote(
  event: Pick<OrinEvent, 'status' | 'registration_closes_at'>,
  now: Date = new Date(),
): string | null {
  if (event.status !== 'published' || !event.registration_closes_at) return null
  const left = new Date(event.registration_closes_at).getTime() - now.getTime()
  if (left <= 0 || left > 3 * DAY) return null
  if (left < DAY) return 'Closes today'
  const days = Math.ceil(left / DAY)
  return `Closes in ${days} days`
}

/** Seats left, from the real capacity and the real count. Only shown when few remain. */
export function seatsNote(capacity: number | null, registered: number | undefined): string | null {
  if (!capacity || registered === undefined) return null
  const left = capacity - registered
  if (left <= 0) return 'Full'
  if (left <= 10 || left / capacity <= 0.2) return `${left} ${left === 1 ? 'seat' : 'seats'} left`
  return null
}
