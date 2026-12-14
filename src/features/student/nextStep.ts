import type { Profile, RegistrationStatus } from '@/lib/database.types'

export type NextStep = { id: string; title: string; why: string; cta: string; to: string }

type Input = {
  eventId: string
  status: RegistrationStatus
  /** The event allows more than one person per team. */
  teamEvent: boolean
  hasTeam: boolean
  /** The soonest open round that ends in the future, if any. */
  openRound?: { name: string; endsAt: string } | null
  profile: Pick<Profile, 'headline' | 'bio' | 'skills'> | null
}

/**
 * The one thing to do next after registering. Hick's law: a person who sees one clear action decides faster
 * than one who sees ten, so we rank the real options and offer the top one first and the rest as a short list.
 * Everything here is true to the person's own data; nothing is invented urgency.
 */
export function nextSteps(i: Input): NextStep[] {
  const steps: NextStep[] = []
  if (i.status === 'approved' && i.openRound) {
    steps.push({ id: 'round', title: `Start ${i.openRound.name}`, why: 'Your next round is open.', cta: 'Open workspace', to: `/events/${i.eventId}/workspace` })
  }
  if (i.status === 'approved' && !i.openRound) {
    steps.push({ id: 'workspace', title: 'Open your event workspace', why: 'Rounds, announcements and your team live here.', cta: 'Open workspace', to: `/events/${i.eventId}/workspace` })
  }
  if ((i.status === 'pending' || i.status === 'approved') && i.teamEvent && !i.hasTeam) {
    steps.push({ id: 'team', title: 'Bring your team in', why: 'This event is for teams. Share your team code so they can join.', cta: 'Open event', to: `/events/${i.eventId}` })
  }
  const profileGaps = [!i.profile?.headline?.trim(), !i.profile?.bio?.trim(), !(i.profile?.skills?.length)].filter(Boolean).length
  if (profileGaps > 0) {
    steps.push({ id: 'profile', title: 'Finish your profile', why: 'Organizers and judges see it, and your skills get verified by certificates.', cta: 'Edit profile', to: '/profile/edit' })
  }
  steps.push({ id: 'calendar', title: 'See it in your calendar', why: 'Every deadline from your events is in one place.', cta: 'Open calendar', to: '/calendar' })
  steps.push({ id: 'explore', title: 'Find your next event', why: 'Browse what else is open at your college and others.', cta: 'Explore events', to: '/explore' })
  return steps
}
