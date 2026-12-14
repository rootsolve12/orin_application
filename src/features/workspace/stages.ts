import { roundState } from '@/features/events/rounds'
import type { Round, RoundOutcomeValue } from '@/lib/database.types'

export type StageState = 'done' | 'current' | 'upcoming' | 'out'

export type Stage = { key: string; label: string; state: StageState }

/** Stages come from the event's real rounds: Registered → each round → Results. */
export function buildStages(
  rounds: Round[],
  outcomes: Map<string, RoundOutcomeValue>,
  registrationApproved: boolean,
  now = new Date(),
): Stage[] {
  const stages: Stage[] = [{ key: 'registered', label: 'Registered', state: registrationApproved ? 'done' : 'current' }]
  let eliminated = false
  let currentAssigned = !registrationApproved
  for (const r of rounds) {
    let state: StageState
    const outcome = outcomes.get(r.id)
    if (eliminated) state = 'upcoming'
    else if (outcome === 'eliminated') {
      state = 'out'
      eliminated = true
    } else if (outcome === 'advanced' || roundState(r, now) === 'done') state = 'done'
    else if (!currentAssigned) {
      state = 'current'
      currentAssigned = true
    } else state = 'upcoming'
    stages.push({ key: r.id, label: r.name, state })
  }
  const allDone = !eliminated && stages.every((s) => s.state === 'done')
  stages.push({ key: 'results', label: 'Results', state: allDone ? 'current' : 'upcoming' })
  return stages
}
