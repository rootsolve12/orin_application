import { parseCheckinCode } from './checkin'

describe('parseCheckinCode', () => {
  const id = '30000000-0000-0000-0000-0000000000c1'
  it('reads the QR payload', () => expect(parseCheckinCode(`orin:checkin:${id}`)).toBe(id))
  it('accepts a typed id', () => expect(parseCheckinCode(` ${id.toUpperCase()} `)).toBe(id))
  it('rejects anything else', () => {
    expect(parseCheckinCode('https://example.com')).toBeNull()
    expect(parseCheckinCode('orin:checkin:nope')).toBeNull()
  })
})
