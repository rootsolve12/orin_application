import { describe, expect, it } from 'vitest'
import { detailsPayload, EMPTY_DETAILS, hasAnyDetail, validateDetails } from './details'

const now = new Date('2026-12-12T00:00:00Z')

describe('profile details', () => {
  it('accepts an empty form', () => {
    expect(validateDetails(EMPTY_DETAILS, now)).toEqual({})
    expect(hasAnyDetail(EMPTY_DETAILS)).toBe(false)
  })
  it('flags a bad phone, year and link', () => {
    const e = validateDetails({ ...EMPTY_DETAILS, phone: 'call me', graduationYear: '1990', githubUrl: 'http://x.io' }, now)
    expect(Object.keys(e).sort()).toEqual(['githubUrl', 'graduationYear', 'phone'])
  })
  it('turns blanks into null and trims interests', () => {
    const p = detailsPayload({ ...EMPTY_DETAILS, city: ' Chennai ', graduationYear: '2027', interests: 'web, AI ,web' })
    expect(p).toMatchObject({ phone: null, city: 'Chennai', graduation_year: 2027, interests: ['web', 'AI'] })
  })
})
