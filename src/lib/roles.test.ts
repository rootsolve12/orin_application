import { AREA_ROLES, canAccess, homePathFor } from './roles'

describe('homePathFor', () => {
  it('sends signed-out people to sign in', () => {
    expect(homePathFor(null)).toBe('/sign-in')
  })
  it('sends people who have not onboarded to onboarding', () => {
    expect(homePathFor({ role: 'organizer', onboarded_at: null })).toBe('/onboarding')
  })
  it('sends each role to its own area', () => {
    const at = '2026-12-11T00:00:00Z'
    expect(homePathFor({ role: 'student', onboarded_at: at })).toBe('/home')
    expect(homePathFor({ role: 'organizer', onboarded_at: at })).toBe('/organizer')
    expect(homePathFor({ role: 'college_admin', onboarded_at: at })).toBe('/college')
    expect(homePathFor({ role: 'super_admin', onboarded_at: at })).toBe('/admin')
  })
})

describe('canAccess', () => {
  it('keeps students out of organizer and admin areas', () => {
    expect(canAccess('student', AREA_ROLES.organizer)).toBe(false)
    expect(canAccess('student', AREA_ROLES.college)).toBe(false)
    expect(canAccess('organizer', AREA_ROLES.admin)).toBe(false)
  })
  it('lets organizers keep their student pages', () => {
    expect(canAccess('organizer', AREA_ROLES.student)).toBe(true)
  })
  it('denies when there is no role', () => {
    expect(canAccess(undefined, AREA_ROLES.student)).toBe(false)
  })
})
