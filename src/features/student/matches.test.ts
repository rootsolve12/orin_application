import { describe, expect, it } from 'vitest'
import type { MentorRequest } from '@/lib/database.types'
import { recentMentorAnswers } from './matches'

describe('recentMentorAnswers', () => {
  const now = new Date('2026-12-12T00:00:00Z')
  const req = (id: string, answered_at: string | null): MentorRequest =>
    ({ id, requester_id: 'u', college_id: 'c', event_id: null, topic: id, message: 'm', status: 'answered', mentor_id: 'm', answer: answered_at ? 'a' : null, answered_at, created_at: '2026-11-01T00:00:00Z' }) as MentorRequest
  it('keeps answers from the last 14 days', () => {
    expect(recentMentorAnswers([req('old', '2026-11-20T00:00:00Z'), req('new', '2026-12-10T00:00:00Z'), req('none', null)], now).map((r) => r.id)).toEqual(['new'])
  })
})
