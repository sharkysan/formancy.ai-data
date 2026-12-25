import { decodeKeyToken } from '@formancy/data-core'

/**
 * A record's token as a page says it to a person: the key it names, as the
 * list shows it -- `38`, a composite key's values `1, 2`, an escaped
 * character itself. A token is `k1:38`, which is what a request carries and
 * nothing a person can read (0218). Read by data-core's own decoder; what
 * it does not decode is returned as it is.
 *
 * To be read and never sent: `['1, 2']` and `['1', '2']` read the same, so
 * the token is what a page keeps, compares and sends.
 */
export function recordKey(token: string): string {
  const key = decodeKeyToken(token)
  return key.ok ? key.values.join(', ') : token
}
