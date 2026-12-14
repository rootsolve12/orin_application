import type { Round, RoundType } from '@/lib/database.types'

export const ROUND_TYPE_LABEL: Record<RoundType, string> = {
  submission: 'Submission',
  quiz: 'Quiz',
  interview: 'Interview',
  presentation: 'Presentation',
  offline: 'On-site',
  other: 'Round',
}

export function roundState(round: Pick<Round, 'starts_at' | 'ends_at'>, now = new Date()) {
  if (round.ends_at && new Date(round.ends_at) <= now) return 'done' as const
  if (!round.starts_at || new Date(round.starts_at) <= now) return 'live' as const
  return 'upcoming' as const
}
