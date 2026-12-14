import type { Registration, Round, RoundOutcomeValue } from '@/lib/database.types'

export type FunnelStep = { label: string; count: number }

/**
 * Drop-off funnel computed from existing data:
 * Registered → Approved → (per round) Submitted → Advanced → … → Completed.
 */
export function buildFunnel(
  registrations: Pick<Registration, 'id' | 'status'>[],
  rounds: Pick<Round, 'id' | 'name' | 'type'>[],
  submissions: { round_id: string; registration_id: string }[],
  outcomes: { round_id: string; registration_id: string; outcome: RoundOutcomeValue }[],
  eventCompleted: boolean,
): FunnelStep[] {
  const active = registrations.filter((r) => r.status !== 'withdrawn')
  const approved = new Set(active.filter((r) => r.status === 'approved').map((r) => r.id))
  const steps: FunnelStep[] = [
    { label: 'Registered', count: active.length },
    { label: 'Approved', count: approved.size },
  ]
  let remaining = new Set(approved)
  for (const round of rounds) {
    if (round.type === 'submission') {
      const submitted = new Set(submissions.filter((s) => s.round_id === round.id).map((s) => s.registration_id))
      steps.push({ label: `${round.name}: submitted`, count: [...remaining].filter((id) => submitted.has(id)).length })
    }
    const decided = outcomes.filter((o) => o.round_id === round.id && o.outcome !== 'pending')
    if (decided.length > 0) {
      const advanced = new Set(decided.filter((o) => o.outcome === 'advanced').map((o) => o.registration_id))
      remaining = new Set([...remaining].filter((id) => advanced.has(id)))
      steps.push({ label: `${round.name}: advanced`, count: remaining.size })
    }
  }
  if (eventCompleted) steps.push({ label: 'Completed', count: remaining.size })
  return steps
}

/** Registrations per day, for the trend chart. */
export function registrationsByDay(registrations: Pick<Registration, 'created_at'>[]): { day: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const r of registrations) {
    const day = r.created_at.slice(0, 10)
    counts.set(day, (counts.get(day) ?? 0) + 1)
  }
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, count]) => ({ day, count }))
}
