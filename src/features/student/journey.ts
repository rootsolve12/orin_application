import { buildStages } from '@/features/workspace/stages'
import type { OrinEvent, Registration, Round, RoundOutcome } from '@/lib/database.types'

export type JourneyTab = 'active' | 'upcoming' | 'completed' | 'cancelled'

export type JourneyRow = {
  registration: Registration
  event: OrinEvent
  tab: JourneyTab
  stage: string
  progress: number
  deadline: string | null
  out: boolean
}

/** Places each registration on a My Journey tab with its current stage, progress and next deadline. */
export function buildJourney(
  registrations: Registration[],
  events: OrinEvent[],
  rounds: Round[],
  outcomes: RoundOutcome[],
  now = new Date(),
): JourneyRow[] {
  const eventById = new Map(events.map((e) => [e.id, e]))
  const rows: JourneyRow[] = []
  for (const reg of registrations) {
    const event = eventById.get(reg.event_id)
    if (!event) continue
    const eventRounds = rounds.filter((r) => r.event_id === event.id).sort((a, b) => a.position - b.position)
    const mine = new Map(outcomes.filter((o) => o.registration_id === reg.id).map((o) => [o.round_id, o.outcome]))
    const stages = buildStages(eventRounds, mine, reg.status === 'approved', now)
    const out = stages.some((s) => s.state === 'out')
    const doneCount = stages.filter((s) => s.state === 'done').length
    const progress = Math.round((doneCount / stages.length) * 100)
    const current = stages.find((s) => s.state === 'current')
    const currentRound = eventRounds.find((r) => r.id === current?.key)

    let stage: string
    if (reg.status === 'withdrawn') stage = 'Withdrawn'
    else if (reg.status === 'rejected') stage = 'Not approved'
    else if (reg.status === 'waitlisted') stage = 'Waitlist'
    else if (reg.status === 'pending') stage = 'Registration review'
    else if (out) stage = `Out after ${stages.find((s) => s.state === 'out')?.label ?? 'a round'}`
    else if (currentRound) stage = `Round ${currentRound.position} · ${currentRound.name}`
    else if (current?.key === 'results') stage = 'Results'
    else stage = 'Registered'

    const ended =
      event.status === 'completed' ||
      event.status === 'archived' ||
      Boolean(event.ends_at && new Date(event.ends_at) < now)
    const started = Boolean(event.starts_at && new Date(event.starts_at) <= now) || event.status === 'in_progress'

    let tab: JourneyTab
    if (reg.status === 'withdrawn' || reg.status === 'rejected') tab = 'cancelled'
    else if (ended || out) tab = 'completed'
    else if (started || (currentRound?.starts_at && new Date(currentRound.starts_at) <= now)) tab = 'active'
    else tab = 'upcoming'

    const deadline =
      tab === 'active' || tab === 'upcoming'
        ? (currentRound?.ends_at ?? (reg.status === 'approved' ? null : event.registration_closes_at) ?? event.starts_at)
        : null

    rows.push({ registration: reg, event, tab, stage, progress: tab === 'completed' && !out ? 100 : progress, deadline, out })
  }
  return rows
}
