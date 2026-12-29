import { afterEach, describe, expect, test } from 'vitest'
import { speak } from './language.js'
import { regional } from './region.js'

/*
 * How a list writes a day, an instant and an amount: as the person's browser
 * has its region, and never another value than the one that is stored (0245).
 */
const inBrowser = (tag: string): void => speak(tag.startsWith('de') ? 'de' : 'en', [tag])
afterEach(() => speak('en', ['en-US']))

describe('an amount', () => {
  // 1.234 is a thousand and more in Germany and one and a bit in Switzerland: written for the wrong region it is another amount.
  test.each([
    ['de-CH', '4401.5000', "4'401.50"],
    ['de-DE', '4401.5000', '4.401,50'],
    ['en-US', '4401.5000', '4,401.50'],
    ['en-GB', '-12.3000', '-12.30'],
  ])('in %s, %s is %s', (tag, stored, written) => {
    inBrowser(tag)
    expect(regional(stored, 'decimal').replaceAll('’', "'")).toBe(written)
  })

  // Rounded to two places, 0.1250 is 0.13 on the screen and 0.125 in the invoice made from it.
  test.each([
    ['0.1250', '0.125'],
    ['0.0001', '0.0001'],
    ['7.0000', '7.00'],
    ['7.5', '7.5'],
    ['-0.5000', '-0.50'],
    ['.5000', '0.50'],
  ])('is never rounded: %s is %s', (stored, written) => {
    inBrowser('en-US')
    expect(regional(stored, 'decimal')).toBe(written)
  })

  // Through a JavaScript number the last digits of it are others, and `Intl` keeps as many places as the browser's release does.
  test('keeps every digit of one longer than a number holds', () => {
    inBrowser('en-US')
    expect(regional('123456789012345678901234.5678', 'decimal')).toBe('123,456,789,012,345,678,901,234.5678')
    expect(regional(`-0.${'0'.repeat(59)}1`, 'decimal')).toBe(`-0.${'0'.repeat(59)}1`)
  })
})

describe('a day', () => {
  // Read as an instant, a day is the one before for whoever is west of Greenwich.
  test.each([
    ['de-CH', '19.05.2025'],
    ['en-US', '05/19/2025'],
    ['en-GB', '19/05/2025'],
  ])('in %s, 2025-05-19 is %s', (tag, written) => {
    inBrowser(tag)
    expect(regional('2025-05-19', 'date')).toBe(written)
  })

  // The browser's own calendar writes the year 44 for 0044, and has a year of five digits in no such text.
  test('of a year of other than four digits is as it is stored', () => {
    expect(regional('12025-05-19', 'date')).toBe('12025-05-19')
    inBrowser('de-CH')
    expect(regional('0044-03-15', 'date')).toBe('15.03.0044')
  })
})

describe('an instant', () => {
  // The form shows it in UTC and the filter counts its days there: in the browser's own zone the list would name another day than both.
  test('is in UTC, and says so', () => {
    inBrowser('de-CH')
    expect(regional('2026-11-17T23:30:00Z', 'utc')).toBe('17.11.2026, 23:30 UTC')
    expect(regional('2026-11-17T23:30:05Z', 'utc')).toBe('17.11.2026, 23:30:05 UTC')
  })

  // A clock in no zone, as its column is: named UTC it would be moved by whatever offset it was written in.
  test('with no zone names none', () => {
    inBrowser('de-CH')
    expect(regional('2026-11-17T08:30:00', 'wall')).toBe('17.11.2026, 08:30')
  })
})

// A value the page cannot read is the database's all the same, and "Invalid Date" is nobody's. A numeric with
// no precision may hold thousands of digits: `Intl` threw at its places, and one such row drew no list at all.
test.each([
  ['', 'decimal'],
  ['NaN', 'decimal'],
  ['9'.repeat(61), 'decimal'],
  [`1.${'0'.repeat(16_000)}1`, 'decimal'],
  ['soon', 'date'],
  ['infinity', 'utc'],
  ['2026-11-17T08:30:00.123456Z', 'utc'],
] as const)('what it cannot write whole, %j as %s, is as it is stored', (stored, kind) => {
  expect(regional(stored, kind)).toBe(stored)
})
