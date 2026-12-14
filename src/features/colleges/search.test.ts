import { describe, expect, it } from 'vitest'
import { acronym, filterColleges } from './search'

const list = [
  { id: '1', name: 'Saveetha Engineering College', city: 'Chennai' },
  { id: '2', name: 'Saveetha School of Engineering', city: 'Chennai' },
  { id: '3', name: 'SSN College of Engineering', city: 'Chennai' },
  { id: '4', name: 'Indian Institute of Technology Madras', city: 'Chennai' },
  { id: '5', name: 'Loyola College', city: 'Chennai' },
]

describe('college search', () => {
  it('builds initials without filler words', () => {
    expect(acronym('Saveetha School of Engineering')).toBe('sse')
    expect(acronym('Indian Institute of Technology Madras')).toBe('iitm')
  })
  it('matches words in any order and ignores case', () => {
    expect(filterColleges(list, 'engineering saveetha').map((c) => c.id)).toEqual(['1', '2'])
  })
  it('matches initials, so SSE finds Saveetha School of Engineering', () => {
    expect(filterColleges(list, 'sse').map((c) => c.id)).toContain('2')
    expect(filterColleges(list, 'IITM').map((c) => c.id)).toEqual(['4'])
  })
  it('returns everything for an empty query and keeps the picked college', () => {
    expect(filterColleges(list, '  ')).toHaveLength(5)
    expect(filterColleges(list, 'loyola', '4').map((c) => c.id).sort()).toEqual(['4', '5'])
  })
})
