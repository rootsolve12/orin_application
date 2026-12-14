import { describe, expect, it } from 'vitest'
import { eventResult, isUserId, move, portfolioPath, resultLabel, suggestUsername, usernameProblem, viewStats } from './portfolio'

describe('portfolio helpers', () => {
  it('compares this month with last month', () => {
    const rows = [
      { viewed_on: '2026-12-02', views: 30 },
      { viewed_on: '2026-12-09', views: 15 },
      { viewed_on: '2026-11-20', views: 30 },
      { viewed_on: '2026-10-20', views: 99 },
    ]
    expect(viewStats(rows, new Date(2026, 11, 11))).toEqual({ current: 45, previous: 30, change: 50 })
    expect(viewStats([], new Date(2026, 11, 11)).change).toBeNull()
  })

  it('reorders featured items', () => {
    expect(move(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c'])
    expect(move(['a', 'b'], 'b', 1)).toEqual(['a', 'b'])
  })

  it('names the best result', () => {
    expect(eventResult({ awards: ['1st place'], kinds: ['winner'] })).toBe('1st place')
    expect(eventResult({ awards: [], kinds: ['participation'] })).toBe('Participation')
    expect(eventResult({ awards: [], kinds: [] })).toBe('Participant')
  })
})

describe('resultLabel', () => {
  const ev = (title: string, awards: string[]) => ({ title, awards, kinds: ['winner'] as never[] })
  it('drops the event title from the award', () => {
    expect(resultLabel(ev('Campus Hack Sprint', ['Campus Hack Sprint · Winner']))).toBe('Winner')
    expect(resultLabel(ev('Campus Hack Sprint', ['Winner — Campus Hack Sprint']))).toBe('Winner')
    expect(resultLabel(ev('Quiz', ['First place']))).toBe('First place')
    expect(resultLabel(ev('Quiz', ['Quiz']))).toBe('Winner')
    expect(resultLabel(ev('Code', ['Codeathon Prize']))).toBe('Codeathon Prize')
    expect(resultLabel(ev('İstanbul Hack', ['İstanbul Hack · Winner']))).toBe('Winner')
  })
})

describe('usernames', () => {
  it('checks the same rule as the database', () => {
    expect(usernameProblem('hitesh-roy')).toBeNull()
    expect(usernameProblem('ab')).not.toBeNull()
    expect(usernameProblem('Hitesh')).not.toBeNull()
    expect(usernameProblem('-hitesh')).not.toBeNull()
    expect(usernameProblem('hi--tesh')).not.toBeNull()
  })
  it('suggests one from a name', () => {
    expect(suggestUsername('Hitesh Roy')).toBe('hitesh-roy')
    expect(suggestUsername('  Zoë  D’Souza ')).toBe('zoe-d-souza')
  })
  it('builds the path from the username, or the id', () => {
    expect(portfolioPath({ user_id: 'u1', settings: { username: 'hitesh-roy' } })).toBe('/p/hitesh-roy')
    expect(portfolioPath({ user_id: 'u1', settings: { username: null } })).toBe('/p/u1')
    expect(isUserId('81000000-0000-0000-0000-0000000000b1')).toBe(true)
    expect(isUserId('hitesh-roy')).toBe(false)
  })
})
