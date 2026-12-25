/*
 * Which internet connection a sign-in comes from, for the count to hold one
 * connection to MAX_PER_CONNECTION places (0227), and what is kept of it: a
 * mark made of its address with a secret of the count's own, never the
 * address. Whoever could read the secret and the marks could try every
 * address there is and find which made one, so both go as soon as nothing
 * is held.
 */

/**
 * The groups of an IPv6 address that name a connection: its /48, the most a
 * provider gives one. A home has a /56 or a /48 of its own, hundreds of /64s
 * and more, and by the /64 each would be another connection.
 */
const GROUPS = 3

/** The connection `address` is of: an IPv4 address itself, or the /48 of an IPv6 one, whose rest is its holder's to choose. */
export function connectionOf(address: string): string {
  if (!address.includes(':')) return address
  const [head = '', tail] = address.toLowerCase().split('::')
  const before = head === '' ? [] : head.split(':')
  const after = tail === undefined || tail === '' ? [] : tail.split(':')
  const zeros = tail === undefined ? 0 : Math.max(0, 8 - before.length - after.length)
  return [...before, ...Array.from({ length: zeros }, () => '0'), ...after]
    .slice(0, GROUPS)
    .map((group) => group.replace(/^0+(?=.)/, ''))
    .join(':')
}

/** The mark of `connection` under `secret`: an HMAC-SHA-256, in hex. */
export async function markOf(connection: string, secret: string): Promise<string> {
  const text = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', text.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mark = new Uint8Array(await crypto.subtle.sign('HMAC', key, text.encode(connection)))
  return [...mark].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
