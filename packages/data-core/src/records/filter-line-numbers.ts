/*
 * A number as a person types it into a filter (0131), and the point it is
 * sent with: which comma can only be a decimal comma, and is taken as one
 * (0243), and what a number the line refuses is read as, which its refusal
 * says.
 */

/** A number with one comma and digits after it. */
const ONE_COMMA = /^[+-]?[0-9]*,[0-9]+$/u
/** One whose comma may as well set off its thousands. */
const THOUSANDS = /^[+-]?[1-9][0-9]{0,2},[0-9]{3}$/u

/**
 * A decimal with its point where the person typed a comma that can only be
 * a decimal comma, as a German or a French keyboard has it: `1000,50`,
 * `1,5`, `0,125` (0243). `1,234` is more than a thousand to one reader and
 * less than two to another, and is left as typed, to be refused.
 */
export const withPoint = (typed: string): string => (ONE_COMMA.test(typed) && !THOUSANDS.test(typed) ? typed.replace(',', '.') : typed)

/** `1'000,50` as the number it is read as: apostrophes dropped, the last point or comma the decimal point. */
export function pointed(typed: string): string {
  const bare = typed.replace(/['’]/gu, '')
  if (bare.includes('.') && bare.includes(',')) {
    const point = Math.max(bare.lastIndexOf('.'), bare.lastIndexOf(','))
    return `${bare.slice(0, point).replace(/[.,]/gu, '')}.${bare.slice(point + 1)}`
  }
  return (bare.match(/,/gu) ?? []).length === 1 ? bare.replace(',', '.') : bare.replace(/,/gu, '')
}
