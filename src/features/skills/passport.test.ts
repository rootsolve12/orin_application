import { describe, expect, it } from 'vitest'
import { buildPassport, fitScore, levelFor } from './passport'

describe('skill passport', () => {
  it('levels only from certified evidence', () => {
    expect([0, 1, 2, 3, 4].map(levelFor)).toEqual(['Claimed', 'Verified', 'Proficient', 'Proficient', 'Advanced'])
  })
  it('merges claimed skills with event skills, case-insensitively', () => {
    const p = buildPassport(['Python', 'Figma'], [
      { title: 'HackNova', skills: ['python', 'IoT'], date: '2026-02-17' },
      { title: 'Sprint', skills: ['Python'], date: '2026-01-28' },
    ])
    expect(p.map((s) => [s.skill, s.level])).toEqual([['Python', 'Proficient'], ['IoT', 'Verified'], ['Figma', 'Claimed']])
    expect(p[0].lastVerified).toBe('2026-02-17')
  })
  it('scores fit by skill overlap', () => {
    expect(fitScore(['python', 'ml'], ['Python'])).toBe(50)
    expect(fitScore([], ['x'])).toBeNull()
  })
})
