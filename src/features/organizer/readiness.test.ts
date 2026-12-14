import { describe, expect, it } from 'vitest'
import type { OrinEvent, Round } from '@/lib/database.types'
import { readinessChecks } from './readiness'

const event = { summary: 'x', about_text: 'a'.repeat(100), banner_url: 'b', starts_at: 'a', ends_at: 'b', registration_closes_at: 'c', venue: null, mode: 'online', capacity: 10, skills: ['Python'] } as unknown as OrinEvent
const round = (o: Partial<Round>) => ({ id: 'r1', name: 'Quiz', type: 'quiz', starts_at: 'a', ends_at: 'b', ...o }) as Round

describe('readiness', () => {
  it('passes a complete event', () => {
    expect(readinessChecks(event, [round({ type: 'submission' })]).every((c) => c.ok)).toBe(true)
  })
  it('flags an empty quiz and missing venue for in-person events', () => {
    const c = readinessChecks({ ...event, mode: 'offline' }, [round({})], { r1: 0 })
    expect(c.filter((x) => !x.ok).map((x) => x.id)).toEqual(['venue', 'quiz-r1'])
  })
})
