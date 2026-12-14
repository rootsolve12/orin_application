import { describe, expect, it } from 'vitest'
import { weeklyDigest } from './digest'

const now = new Date('2026-12-12T12:00:00Z')
const d = (days: number) => ({ at: new Date(now.getTime() + days * 86_400_000).toISOString() })

describe('weeklyDigest', () => {
  it('counts the past week for activity and the coming week for deadlines', () => {
    const r = weeklyDigest({ joined: [d(-1), d(-9)], certificates: [d(-6), d(-8)], deadlines: [d(2), d(9), d(-1), { at: null }] }, now)
    expect(r).toMatchObject({ joined: 1, certificates: 1, deadlines: 1, quiet: false })
  })
  it('is quiet with nothing', () => {
    expect(weeklyDigest({ joined: [], certificates: [], deadlines: [] }, now).quiet).toBe(true)
  })
})
