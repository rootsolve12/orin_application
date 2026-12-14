import { describe, expect, it } from 'vitest'
import { parseSkills, yearLabel } from './years'

describe('parseSkills', () => {
  it('trims and removes duplicates, ignoring case', () => {
    expect(parseSkills(' python, CAD ,Python,, ')).toEqual(['python', 'CAD'])
  })
  it('keeps at most 12', () => {
    expect(parseSkills(Array.from({ length: 20 }, (_, i) => `s${i}`).join(',')).length).toBe(12)
  })
})

describe('yearLabel', () => {
  it('labels known values and ignores others', () => {
    expect(yearLabel('2')).toBe('2nd year')
    expect(yearLabel(null)).toBeNull()
  })
})
