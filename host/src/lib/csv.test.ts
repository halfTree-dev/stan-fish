import { describe, expect, it } from 'vitest'
import { CSV_BOM, csvField, toCsv } from './csv'

describe('csv', () => {
  it('leaves plain fields untouched', () => {
    expect(csvField('plain')).toBe('plain')
    expect(toCsv([['a', 'b'], ['1', '2']])).toBe('a,b\r\n1,2')
  })

  it('quotes fields containing commas, quotes or line breaks', () => {
    expect(csvField('a,b')).toBe('"a,b"')
    expect(csvField('say "hi"')).toBe('"say ""hi"""')
    expect(csvField('line\nbreak')).toBe('"line\nbreak"')
    expect(csvField('cr\r\nlf')).toBe('"cr\r\nlf"')
  })

  it('escapes json payloads so spreadsheets keep one column', () => {
    expect(toCsv([['t', '{"a":[1,2],"q":"x"}']])).toBe('t,"{""a"":[1,2],""q"":""x""}"')
  })

  it('serializes an empty table as an empty string', () => {
    expect(toCsv([])).toBe('')
  })

  it('exposes a byte order mark for utf-8 csv files', () => {
    expect(CSV_BOM.charCodeAt(0)).toBe(0xfeff)
  })
})
