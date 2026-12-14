import { describe, expect, it } from 'vitest'
import { NEXT_STATUS, isOpen } from './labels'

describe('incident labels', () => {
  it('walks statuses forward and stops at resolved', () => {
    expect(NEXT_STATUS.investigating).toBe('identified')
    expect(NEXT_STATUS.monitoring).toBe('resolved')
    expect(NEXT_STATUS.resolved).toBeUndefined()
  })
  it('treats only resolved as closed', () => {
    expect(isOpen('monitoring')).toBe(true)
    expect(isOpen('resolved')).toBe(false)
  })
})
