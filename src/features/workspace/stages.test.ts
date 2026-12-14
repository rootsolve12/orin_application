import type { Round } from '@/lib/database.types'
import { buildStages } from './stages'

const now = new Date('2027-03-10T12:00:00Z')
const round = (id: string, starts: string | null, ends: string | null): Round => ({
  id,
  event_id: 'e',
  name: id,
  type: 'submission',
  starts_at: starts,
  ends_at: ends,
  instructions: null,
  cutoff: null,
  rubric: [],
  quiz_minutes: null,
  position: 1,
  created_at: '',
})
const rounds = [
  round('Prelims', '2027-03-01T00:00:00Z', '2027-03-05T00:00:00Z'),
  round('Semis', '2027-03-09T00:00:00Z', '2027-03-12T00:00:00Z'),
  round('Finals', '2027-03-20T00:00:00Z', '2027-03-21T00:00:00Z'),
]

describe('buildStages', () => {
  it('builds stages from the event’s own rounds', () => {
    const stages = buildStages(rounds, new Map(), true, now)
    expect(stages.map((s) => s.label)).toEqual(['Registered', 'Prelims', 'Semis', 'Finals', 'Results'])
    expect(stages.map((s) => s.state)).toEqual(['done', 'done', 'current', 'upcoming', 'upcoming'])
  })
  it('keeps registration as the current stage until approved', () => {
    const stages = buildStages(rounds, new Map(), false, now)
    expect(stages[0].state).toBe('current')
    expect(stages.filter((s) => s.state === 'current')).toHaveLength(1)
  })
  it('stops at the round where someone was eliminated', () => {
    const stages = buildStages(rounds, new Map([['Prelims', 'eliminated' as const]]), true, now)
    expect(stages.map((s) => s.state)).toEqual(['done', 'out', 'upcoming', 'upcoming', 'upcoming'])
  })
})
