import { toCsv } from './csv'

describe('toCsv', () => {
  it('quotes values and escapes quotes', () => {
    expect(toCsv(['Name'], [['Asha "A" Rao']])).toBe('"Name"\r\n"Asha ""A"" Rao"')
  })
  it('neutralises spreadsheet formulas', () => {
    expect(toCsv(['x'], [['=HYPERLINK("bad")']])).toBe('"x"\r\n"\'=HYPERLINK(""bad"")"')
  })
  it('writes empty cells for missing values', () => {
    expect(toCsv(['a', 'b'], [[null, 3]])).toBe('"a","b"\r\n"","3"')
  })
})
