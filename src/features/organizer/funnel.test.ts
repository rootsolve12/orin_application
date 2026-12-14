import { buildFunnel, registrationsByDay } from './funnel'
import { buildNudges } from './nudges'
import { averageScore } from './rubric'

describe('buildFunnel', () => {
  const regs = [
    { id: 'a', status: 'approved' as const },
    { id: 'b', status: 'approved' as const },
    { id: 'c', status: 'approved' as const },
    { id: 'd', status: 'pending' as const },
    { id: 'e', status: 'withdrawn' as const },
  ]
  const rounds = [
    { id: 'r1', name: 'Ideas', type: 'submission' as const },
    { id: 'r2', name: 'Finals', type: 'presentation' as const },
  ]
  it('counts each stage from real data', () => {
    const steps = buildFunnel(
      regs,
      rounds,
      [
        { round_id: 'r1', registration_id: 'a' },
        { round_id: 'r1', registration_id: 'b' },
      ],
      [
        { round_id: 'r1', registration_id: 'a', outcome: 'advanced' },
        { round_id: 'r1', registration_id: 'b', outcome: 'eliminated' },
        { round_id: 'r1', registration_id: 'c', outcome: 'eliminated' },
      ],
      true,
    )
    expect(steps).toEqual([
      { label: 'Registered', count: 4 },
      { label: 'Approved', count: 3 },
      { label: 'Ideas: submitted', count: 2 },
      { label: 'Ideas: advanced', count: 1 },
      { label: 'Completed', count: 1 },
    ])
  })
})

describe('registrationsByDay', () => {
  it('groups by day in order', () => {
    expect(
      registrationsByDay([{ created_at: '2027-01-02T10:00:00Z' }, { created_at: '2027-01-01T10:00:00Z' }, { created_at: '2027-01-02T11:00:00Z' }]),
    ).toEqual([
      { day: '2027-01-01', count: 1 },
      { day: '2027-01-02', count: 2 },
    ])
  })
})

describe('averageScore', () => {
  it('averages to one decimal', () => {
    expect(averageScore([40, 45, 50])).toBe(45)
    expect(averageScore([41, 42])).toBe(41.5)
    expect(averageScore([])).toBeNull()
  })
})

describe('buildNudges', () => {
  it('puts pending reviews and drafts first', () => {
    const base = {
      title: 'Hack',
      starts_at: null,
      registration_closes_at: null,
      ends_at: null,
    }
    const nudges = buildNudges(
      [
        { ...base, id: '1', status: 'pending_approval' },
        { ...base, id: '2', status: 'draft' },
      ] as never,
      new Map([['1', { pending: 2, approved: 0, waitlisted: 0, rejected: 0, withdrawn: 0 }]]),
    )
    expect(nudges.map((n) => n.key)).toEqual(['1:pending', '2:date', '1:approval'])
  })
})
