import type { OrinEvent, Registration, Round } from '@/lib/database.types'
import { buildJourney } from './journey'

const now = new Date('2027-02-03T10:00:00Z')
const event = (id: string, starts: string, extra: Partial<OrinEvent> = {}) =>
  ({ id, status: 'published', starts_at: starts, ends_at: null, registration_closes_at: '2027-02-10T00:00:00Z', ...extra }) as OrinEvent
const reg = (id: string, event_id: string, status: Registration['status']) =>
  ({ id, event_id, user_id: 'u', team_id: null, status }) as Registration
const round = (id: string, event_id: string, position: number, starts: string, ends: string) =>
  ({ id, event_id, position, name: `R${position}`, starts_at: starts, ends_at: ends }) as Round

describe('buildJourney', () => {
  it('sorts registrations onto tabs with stage and deadline', () => {
    const rows = buildJourney(
      [reg('a', 'e1', 'approved'), reg('b', 'e2', 'pending'), reg('c', 'e3', 'withdrawn'), reg('d', 'e4', 'approved')],
      [
        event('e1', '2027-02-01T00:00:00Z', { status: 'in_progress' }),
        event('e2', '2027-03-01T00:00:00Z'),
        event('e3', '2027-03-01T00:00:00Z'),
        event('e4', '2027-01-01T00:00:00Z', { status: 'completed' }),
      ],
      [
        round('r1', 'e1', 1, '2027-01-25T00:00:00Z', '2027-01-30T00:00:00Z'),
        round('r2', 'e1', 2, '2027-02-01T00:00:00Z', '2027-02-05T18:29:00Z'),
      ],
      [{ round_id: 'r1', registration_id: 'a', outcome: 'advanced', decided_by: null, decided_at: null }],
      now,
    )
    const byId = new Map(rows.map((r) => [r.registration.id, r]))
    expect(byId.get('a')).toMatchObject({ tab: 'active', stage: 'Round 2 · R2', deadline: '2027-02-05T18:29:00Z' })
    expect(byId.get('a')!.progress).toBe(50)
    expect(byId.get('b')).toMatchObject({ tab: 'upcoming', stage: 'Registration review', deadline: '2027-02-10T00:00:00Z' })
    expect(byId.get('c')).toMatchObject({ tab: 'cancelled', stage: 'Withdrawn' })
    expect(byId.get('d')).toMatchObject({ tab: 'completed', progress: 100 })
  })

  it('moves an eliminated entry to completed', () => {
    const rows = buildJourney(
      [reg('a', 'e1', 'approved')],
      [event('e1', '2027-02-01T00:00:00Z', { status: 'in_progress' })],
      [round('r1', 'e1', 1, '2027-01-25T00:00:00Z', '2027-02-10T00:00:00Z')],
      [{ round_id: 'r1', registration_id: 'a', outcome: 'eliminated', decided_by: null, decided_at: null }],
      now,
    )
    expect(rows[0]).toMatchObject({ tab: 'completed', stage: 'Out after R1', out: true })
  })
})
