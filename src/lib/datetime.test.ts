import { fromLocalInput, toLocalInput } from './datetime'

describe('datetime-local conversion', () => {
  it('round-trips a timestamp', () => {
    const iso = new Date(2027, 0, 15, 9, 30).toISOString()
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso)
  })
  it('treats empty values as null', () => {
    expect(toLocalInput(null)).toBe('')
    expect(fromLocalInput('')).toBeNull()
    expect(fromLocalInput('not a date')).toBeNull()
  })
})
