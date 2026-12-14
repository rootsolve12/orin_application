import { describeAction, safeHttpUrl } from './audit'

describe('describeAction', () => {
  it('labels known and status actions in plain language', () => {
    expect(describeAction('college.suspended')).toBe('suspended a college')
    expect(describeAction('event.status.pending_approval')).toBe('moved an event to pending approval')
    expect(describeAction('something.new_thing')).toBe('something new thing')
  })
})

describe('safeHttpUrl', () => {
  it('keeps http(s) links and drops everything else', () => {
    expect(safeHttpUrl('https://college.edu/id.pdf')).toBe('https://college.edu/id.pdf')
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull()
    expect(safeHttpUrl('not a url')).toBeNull()
    expect(safeHttpUrl(null)).toBeNull()
  })
})
