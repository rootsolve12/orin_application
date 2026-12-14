import { describe, expect, it } from 'vitest'
import { nextSteps } from './nextStep'

const base = { eventId: 'e1', status: 'approved' as const, teamEvent: false, hasTeam: false, openRound: null, profile: { headline: 'x', bio: 'y', skills: ['a'] } }

describe('nextSteps', () => {
  it('leads with the open round for an approved student', () => {
    const s = nextSteps({ ...base, openRound: { name: 'Idea submission', endsAt: '2026-12-20' } })
    expect(s[0].id).toBe('round')
    expect(s[0].to).toBe('/events/e1/workspace')
  })

  it('asks for a team before the profile when the event is for teams', () => {
    const s = nextSteps({ ...base, status: 'pending', teamEvent: true, profile: { headline: null, bio: null, skills: [] } })
    expect(s.map((x) => x.id).slice(0, 2)).toEqual(['team', 'profile'])
  })

  it('does not nag a complete profile and always ends with calendar then explore', () => {
    const s = nextSteps(base)
    expect(s.map((x) => x.id)).toEqual(['workspace', 'calendar', 'explore'])
  })

  it('does not offer the round while approval is pending', () => {
    const s = nextSteps({ ...base, status: 'pending', openRound: { name: 'R1', endsAt: '2026-12-20' } })
    expect(s.some((x) => x.id === 'round')).toBe(false)
  })
})
