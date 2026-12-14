import { describe, expect, it } from 'vitest'
import { buildImpact } from './impact'

describe('buildImpact', () => {
  it('counts only active registrations and computes attendance from approved ones', () => {
    const i = buildImpact(
      [
        { status: 'approved', checked_in_at: '2026-01-01', team_id: 't1' },
        { status: 'approved', checked_in_at: null, team_id: 't1' },
        { status: 'pending', checked_in_at: null, team_id: null },
        { status: 'withdrawn', checked_in_at: null, team_id: 't2' },
      ],
      [{ kind: 'winner' }, { kind: 'participation' }, { kind: 'participation' }],
    )
    expect(i.registered).toBe(3)
    expect(i.approved).toBe(2)
    expect(i.attendanceRate).toBe(50)
    expect(i.teams).toBe(1)
    expect(i.certificates).toEqual({ participation: 2, merit: 0, winner: 1 })
  })

  it('has no attendance rate when nobody is approved', () => {
    expect(buildImpact([], []).attendanceRate).toBeNull()
  })
})
