import { isStaffPath } from './host'

describe('isStaffPath', () => {
  it('matches the staff areas and their children only', () => {
    expect(isStaffPath('/admin')).toBe(true)
    expect(isStaffPath('/college/events')).toBe(true)
    expect(isStaffPath('/staff')).toBe(true)
    expect(isStaffPath('/colleges')).toBe(false)
    expect(isStaffPath('/home')).toBe(false)
  })
})
