import type { MentorRequest } from '@/lib/database.types'

/** Mentor answers from the last 14 days, newest first. */
export function recentMentorAnswers(reqs: MentorRequest[], now: Date) {
  const from = now.getTime() - 14 * 86_400_000
  return reqs
    .filter((r) => r.answer && r.answered_at && new Date(r.answered_at).getTime() >= from)
    .sort((a, b) => b.answered_at!.localeCompare(a.answered_at!))
}
