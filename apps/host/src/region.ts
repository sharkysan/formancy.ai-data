import { locale } from './language.js'
import { t } from './say.js'

/*
 * A stored day, instant or amount as the person's region writes it (0245):
 * 19.05.2025 and 4'401.50 in Switzerland, 05/19/2025 and 4,401.50 in the
 * United States, whatever language the page speaks of those it has.
 *
 * What is shown is what is stored. The region says the order of a day and
 * the signs between: its digits are the value's own, so no `Date` reads it
 * and moves it by a zone, and of an amount the region groups the whole and
 * gives the signs, while its places are those stored: of its zeros at the
 * end those past the second go, and nothing is rounded. What is of no such
 * shape -- a year of five digits, an instant with a fraction of a second,
 * `NaN`, an amount longer than anybody groups -- is written as it is stored.
 */

/** What a value of a column is: a day, an instant, a clock in no zone or an exact amount. */
export type Written = 'date' | 'utc' | 'wall' | 'decimal'

/** Sixty digits on either side of the point: more than SQL Server holds and anybody reads. PostgreSQL holds thousands, and a list of those is not to be worked at with every draw. */
const AMOUNT = /^(-?)(\d{0,60})(?:\.(\d{1,60}))?$/
const DAY = /^(\d{4})-(\d\d)-(\d\d)$/
const INSTANT = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d)(?::(\d\d))?(?:\.0+)?(Z)?$/

function amount(stored: string): string | null {
  const [, sign = '', whole = '', part = ''] = AMOUNT.exec(stored) ?? []
  if (whole === '' && part === '') return null
  const region = new Intl.NumberFormat(locale())
  // The region's signs, off any amount that has them all: the places are the value's own, however many a column holds.
  const signs = new Map(region.formatToParts(-1.5).map(({ type, value }) => [type, value]))
  const places = part.replace(/0+$/, '').padEnd(Math.min(2, part.length), '0')
  return `${sign === '' ? '' : (signs.get('minusSign') ?? sign)}${region.format(BigInt(whole))}${places === '' ? '' : `${signs.get('decimal') ?? '.'}${places}`}`
}

/** Any day: its parts give the region's order and signs, and are written over. */
const SOME_DAY = new Date(Date.UTC(2026, 10, 17))

function day(stored: string): string | null {
  const read = DAY.exec(stored)
  if (read === null) return null
  const own: Partial<Record<Intl.DateTimeFormatPartTypes, string | undefined>> = { year: read[1], month: read[2], day: read[3] }
  return new Intl.DateTimeFormat(locale(), { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
    .formatToParts(SOME_DAY)
    .map(({ type, value }) => own[type] ?? value)
    .join('')
}

/** An instant to the minute, and to the second where it has one: in UTC, as the form shows it and the filter counts its days (0104), and saying so. */
function instant(stored: string, zoned: boolean): string | null {
  const [, on = '', at, seconds = '00', zone] = INSTANT.exec(stored) ?? []
  const written = day(on)
  if (written === null || (zone !== undefined) !== zoned) return null
  const time = `${written}, ${String(at)}${seconds === '00' ? '' : `:${seconds}`}`
  return zoned ? t('{time} UTC', { time }) : time
}

/** `stored` as the person's region writes it, and as it is where it has no such shape. */
export function regional(stored: string, as: Written): string {
  const written = as === 'decimal' ? amount(stored) : as === 'date' ? day(stored) : instant(stored, as === 'utc')
  return written ?? stored
}
