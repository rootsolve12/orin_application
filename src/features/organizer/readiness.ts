import type { OrinEvent, Round } from '@/lib/database.types'

export type ReadinessCheck = { id: string; label: string; ok: boolean; hint: string; fixTo?: 'edit' | 'rounds' }

/** What participants will notice is missing before the event goes live (atlas ORG-16W). */
export function readinessChecks(e: OrinEvent, rounds: Round[], quizQuestionCounts: Record<string, number> = {}): ReadinessCheck[] {
  const checks: ReadinessCheck[] = [
    { id: 'summary', label: 'One-line summary', ok: Boolean(e.summary?.trim()), hint: 'Shown on every event card.', fixTo: 'edit' },
    { id: 'about', label: 'Full description', ok: Boolean(e.about_text && e.about_text.trim().length >= 80), hint: 'At least a short paragraph about the event.', fixTo: 'edit' },
    { id: 'banner', label: 'Banner image', ok: Boolean(e.banner_url), hint: 'Events with a banner stand out in Explore.', fixTo: 'edit' },
    { id: 'dates', label: 'Start and end dates', ok: Boolean(e.starts_at && e.ends_at), hint: 'Participants plan around these.', fixTo: 'edit' },
    { id: 'window', label: 'Registration window', ok: Boolean(e.registration_closes_at), hint: 'Set when registration closes.', fixTo: 'edit' },
    { id: 'venue', label: 'Venue', ok: e.mode === 'online' || Boolean(e.venue?.trim()), hint: 'In-person and hybrid events need a venue.', fixTo: 'edit' },
    { id: 'capacity', label: 'Capacity', ok: e.capacity !== null, hint: 'Without a cap everyone is approved automatically.', fixTo: 'edit' },
    { id: 'skills', label: 'Skills it builds', ok: e.skills.length > 0, hint: 'Verified on participants’ profiles.', fixTo: 'edit' },
    { id: 'rounds', label: 'At least one round', ok: rounds.length > 0, hint: 'Rounds define how people progress.', fixTo: 'edit' },
  ]
  for (const r of rounds) {
    if (!r.starts_at || !r.ends_at) checks.push({ id: `dates-${r.id}`, label: `${r.name}: dates`, ok: false, hint: 'Give the round a start and end.', fixTo: 'edit' })
    if (r.type === 'quiz') checks.push({ id: `quiz-${r.id}`, label: `${r.name}: quiz questions`, ok: (quizQuestionCounts[r.id] ?? 0) > 0, hint: 'Participants can’t start an empty quiz.', fixTo: 'rounds' })
  }
  return checks
}
