import type { OrinEvent } from '@/lib/database.types'
import { matchScore, readRadarFilters } from './radar'

describe('radar', () => {
  it('reads filters from the URL', () => {
    const f = readRadarFilters(new URLSearchParams('q=climate&category=Hackathon,Workshop&mode=online,bogus&mine=1&sort=soonest'))
    expect(f).toMatchObject({ q: 'climate', categories: ['Hackathon', 'Workshop'], modes: ['online'], myCollege: true, sort: 'soonest' })
  })
  it('scores skills, history and college, and explains why', () => {
    const e = { title: 'Climate ML Hack', summary: 'Build with Python', category: 'Hackathon', theme_tracks: [], college_id: 'c1', about_text: null } as unknown as OrinEvent
    const m = matchScore(e, { skills: ['Python', 'Figma'], college_id: 'c1' }, ['Hackathon'])
    expect(m.score).toBe(80)
    expect(m.reason).toBe('Python match')
    expect(matchScore(e, { skills: [], college_id: null }, []).score).toBe(40)
  })
})
