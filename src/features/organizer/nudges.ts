import type { OrinEvent, RegistrationStatus } from '@/lib/database.types'

export type Nudge = { key: string; text: string; to: string; tone: 'action' | 'info' }

/** What needs an organizer's attention, most urgent first. */
export function buildNudges(
  events: OrinEvent[],
  stats: Map<string, Record<RegistrationStatus, number>> | undefined,
  now = new Date(),
): Nudge[] {
  const nudges: Nudge[] = []
  for (const e of events) {
    const pending = stats?.get(e.id)?.pending ?? 0
    if (pending > 0) {
      nudges.push({
        key: `${e.id}:pending`,
        text: `${pending} ${pending === 1 ? 'registration is' : 'registrations are'} waiting for review in ${e.title}`,
        to: `/organizer/events/${e.id}?tab=registrations`,
        tone: 'action',
      })
    }
    if (e.status === 'draft' && !e.starts_at) {
      nudges.push({ key: `${e.id}:date`, text: `Add a start date to ${e.title} so you can submit it`, to: `/organizer/events/${e.id}/edit`, tone: 'action' })
    } else if (e.status === 'draft') {
      nudges.push({ key: `${e.id}:submit`, text: `${e.title} is ready to submit for approval`, to: `/organizer/events/${e.id}`, tone: 'action' })
    }
    if (e.status === 'pending_approval') {
      nudges.push({ key: `${e.id}:approval`, text: `${e.title} is waiting for your college admin’s approval`, to: `/organizer/events/${e.id}`, tone: 'info' })
    }
    if (e.status === 'published' && e.registration_closes_at && new Date(e.registration_closes_at) < now) {
      nudges.push({ key: `${e.id}:close`, text: `Registration window for ${e.title} has passed. Close registration?`, to: `/organizer/events/${e.id}`, tone: 'action' })
    }
    if (e.status === 'in_progress' && e.ends_at && new Date(e.ends_at) < now) {
      nudges.push({ key: `${e.id}:complete`, text: `${e.title} has ended. Mark it completed and issue certificates.`, to: `/organizer/events/${e.id}?tab=certificates`, tone: 'action' })
    }
  }
  return nudges.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === 'action' ? -1 : 1))
}
