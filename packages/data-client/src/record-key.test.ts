import { encodeKeyToken } from '@formancy/data-core'
import { describe, expect, test } from 'vitest'
import { recordKey } from './record-key.js'

/*
 * A record's token as a page says it to a person (0218): the key the list
 * shows, never how the codec spells it. The tokens are made by the encoder
 * itself, so a spelling it changes is one this hears of.
 */

const token = (...values: string[]): string => {
  const encoded = encodeKeyToken(values)
  if (!encoded.ok) throw new Error(encoded.message)
  return encoded.token
}

describe('recordKey', () => {
  // The list shows an order as 38. A page that called it `k1:38` would show
  // the version of the key codec, which nobody at a desk can read.
  test('a key of one column is its value', () => {
    expect(recordKey(token('38'))).toBe('38')
    expect(recordKey(token('12.50'))).toBe('12.50')
    expect(recordKey(token('0b6e1f0a-6c1d-4a53-9b7e-1f2d3c4b5a69'))).toBe('0b6e1f0a-6c1d-4a53-9b7e-1f2d3c4b5a69')
  })

  // "1,2" run together reads as one number with a decimal comma.
  test("a composite key is its columns' values, in order, a comma and a space between them", () => {
    expect(recordKey(token('1', '2'))).toBe('1, 2')
    expect(recordKey(token('ch', '7', 'A.1'))).toBe('ch, 7, A.1')
  })

  // Only the prefix cut off, "k1:Z~00FCrich~002F7" would leave the escapes for a person to read.
  test('an escaped character is itself, a comma of a value among them', () => {
    expect(recordKey(token('Zürich/7'))).toBe('Zürich/7')
    expect(recordKey(token('a,b', '~'))).toBe('a,b, ~')
    expect(recordKey(token('🚲 1'))).toBe('🚲 1')
  })

  // The cost of saying a key as a person reads it, and why a page keeps the
  // token: one that compared or sent these names would take one record for
  // the other.
  test('two keys whose values hold commas can be said the same', () => {
    expect(token('a, b', 'c')).not.toBe(token('a', 'b, c'))
    expect(recordKey(token('a, b', 'c'))).toBe(recordKey(token('a', 'b, c')))
  })

  // A token of a later codec, or no token at all, is still the only name the
  // page has for the record: an empty name, or a throw, would leave it none.
  test('what does not decode is said as it is', () => {
    for (const other of ['k2:38', '38', '', 'k1:3 8', 'k1:~00fc', 'K1:38', `k1:${'9'.repeat(200)}`]) expect(recordKey(other)).toBe(other)
  })
})
