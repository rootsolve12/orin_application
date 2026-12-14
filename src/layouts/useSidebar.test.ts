import { describe, expect, it } from 'vitest'
import { SIDEBAR_KEY, isTypingTarget, readCollapsed } from './useSidebar'

describe('readCollapsed', () => {
  it('is false with nothing saved', () => {
    expect(readCollapsed({ getItem: () => null })).toBe(false)
    expect(readCollapsed(undefined)).toBe(false)
  })
  it('is true only for the saved rail choice', () => {
    expect(readCollapsed({ getItem: (k) => (k === SIDEBAR_KEY ? 'rail' : null) })).toBe(true)
    expect(readCollapsed({ getItem: () => 'wide' })).toBe(false)
  })
  it('falls back to the full sidebar if storage throws', () => {
    expect(readCollapsed({ getItem: () => { throw new Error('blocked') } })).toBe(false)
  })
})

describe('isTypingTarget', () => {
  it('ignores keys typed in fields', () => {
    expect(isTypingTarget(document.createElement('input'))).toBe(true)
    expect(isTypingTarget(document.createElement('textarea'))).toBe(true)
    expect(isTypingTarget(document.createElement('div'))).toBe(false)
    expect(isTypingTarget(null)).toBe(false)
  })
})
