import { describe, expect, it } from 'vitest'
import { addUsage, category, npsScore, readUsage, usedEnough } from './rules'

describe('usage', () => {
  it('reads nothing or junk as no use', () => {
    expect(readUsage(null)).toEqual({ seconds: 0, days: [] })
    expect(readUsage('not json')).toEqual({ seconds: 0, days: [] })
    expect(readUsage('{"seconds":-5,"days":[1,"2027-01-01"]}')).toEqual({ seconds: 0, days: ['2027-01-01'] })
  })
  it('asks after five minutes of use', () => {
    expect(usedEnough({ seconds: 299, days: ['a'] })).toBe(false)
    expect(usedEnough({ seconds: 300, days: ['a'] })).toBe(true)
  })
  it('asks on the third separate day', () => {
    expect(usedEnough({ seconds: 10, days: ['a', 'b'] })).toBe(false)
    expect(usedEnough({ seconds: 10, days: ['a', 'b', 'c'] })).toBe(true)
  })
  it('counts a day once however long the visit', () => {
    let u = readUsage(null)
    u = addUsage(u, 15, '2027-01-01')
    u = addUsage(u, 15, '2027-01-01')
    expect(u).toEqual({ seconds: 30, days: ['2027-01-01'] })
  })
})

describe('scoring', () => {
  it('splits 0-6, 7-8 and 9-10', () => {
    expect([0, 6, 7, 8, 9, 10].map(category)).toEqual(['detractor', 'detractor', 'passive', 'passive', 'promoter', 'promoter'])
  })
  it('is promoters minus detractors as a percentage', () => {
    expect(npsScore(5, 1, 10)).toBe(40)
    expect(npsScore(1, 1, 2)).toBe(0)
    expect(npsScore(0, 0, 0)).toBeNull()
  })
})
