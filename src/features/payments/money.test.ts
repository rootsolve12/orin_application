import { describe, expect, it } from 'vitest'
import { formatFee } from './money'

describe('formatFee', () => {
  it('shows Free for no fee', () => {
    expect(formatFee(null)).toBe('Free')
    expect(formatFee(0)).toBe('Free')
  })
  it('formats rupees', () => {
    expect(formatFee(250)).toBe('₹250')
    expect(formatFee(1500.5)).toContain('1,500.5')
  })
})
