import type { OrinEvent } from '@/lib/database.types'
import { compareRows, scheduleClash, teamSize } from './compare'

const e = (over: Partial<OrinEvent>) =>
  ({ mode: 'online', venue: null, team_min: 1, team_max: 1, capacity: null, rewards: [], theme_tracks: [], starts_at: null, ends_at: null, registration_closes_at: null, ...over }) as OrinEvent

describe('compare', () => {
  it('describes team size', () => {
    expect(teamSize({ team_min: 1, team_max: 1 })).toBe('Solo')
    expect(teamSize({ team_min: 1, team_max: 2 })).toBe('Solo or up to 2')
    expect(teamSize({ team_min: 2, team_max: 4 })).toBe('2–4')
  })
  it('flags rows that differ and urgent deadlines', () => {
    const now = new Date('2027-02-03T00:00:00Z')
    const rows = compareRows([e({ team_max: 4, team_min: 2, registration_closes_at: '2027-02-05T00:00:00Z' }), e({})], now)
    expect(rows.find((r) => r.label === 'Team size')?.differs).toBe(true)
    expect(rows.find((r) => r.label === 'Mode')?.differs).toBe(false)
    expect(rows.find((r) => r.label === 'Registration closes')?.values[0].urgent).toBe(true)
  })
  it('finds overlapping events', () => {
    const a: { starts_at: string | null; ends_at: string | null } = { starts_at: '2027-02-10T00:00:00Z', ends_at: '2027-02-12T00:00:00Z' }
    expect(scheduleClash(a, [{ starts_at: '2027-02-11T00:00:00Z', ends_at: null }])).toBeDefined()
    expect(scheduleClash(a, [{ starts_at: '2027-02-13T00:00:00Z', ends_at: null }])).toBeUndefined()
  })
})
