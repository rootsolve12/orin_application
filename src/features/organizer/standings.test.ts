import { describe, expect, it } from 'vitest'
import { computeStandings } from './standings'

describe('standings', () => {
  it('averages judges per round, sums rounds, counts teams once and shares ranks on ties', () => {
    const s = computeStandings({
      registrations: [
        { id: 'a', name: 'Ann', teamName: 'Byte', team_id: 't' },
        { id: 'b', name: 'Bo', teamName: 'Byte', team_id: 't' },
        { id: 'c', name: 'Cy', teamName: null, team_id: null },
        { id: 'd', name: 'Di', teamName: null, team_id: null },
      ],
      rounds: [{ id: 'r1', name: 'One' }],
      submissions: [
        { id: 's1', round_id: 'r1', registration_id: 'a' },
        { id: 's2', round_id: 'r1', registration_id: 'c' },
        { id: 's3', round_id: 'r1', registration_id: 'd' },
      ],
      scores: [
        { submission_id: 's1', total: 40 },
        { submission_id: 's1', total: 50 },
        { submission_id: 's2', total: 30 },
        { submission_id: 's3', total: 30 },
      ],
    })
    expect(s.map((r) => [r.entrant, r.total, r.rank])).toEqual([['Byte', 45, 1], ['Cy', 30, 2], ['Di', 30, 2]])
  })
})
