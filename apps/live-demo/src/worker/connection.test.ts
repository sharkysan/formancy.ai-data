import { describe, expect, test } from 'vitest'
import { connectionOf, markOf } from './connection.js'

/** What is kept of a visitor's address for the count of one connection's places (0227): which connection it is, and a mark in its place. */
describe('a connection', () => {
  // A device on IPv6 has as many addresses as it likes inside its /64, and a
  // home as many /64s as its /56 or /48 holds: counted by either, one machine
  // is a new connection at each sign-in. Watched failing with the /64.
  test('is an IPv4 address, or the /48 of an IPv6 one however it is written', () => {
    expect(connectionOf('203.0.113.7')).toBe('203.0.113.7')
    for (const address of ['2001:db8:12:34::1', '2001:0DB8:0012:00ff:a:b:c:d', '2001:db8:12:ffff:ffff:ffff:ffff:ffff', '2001:db8:12::']) {
      expect(connectionOf(address), address).toBe('2001:db8:12')
    }
    expect(connectionOf('2001:db8::1')).toBe('2001:db8:0')
    expect(connectionOf('2001:db8:13::1')).not.toBe(connectionOf('2001:db8:12::1'))
  })

  // The address itself is nobody's to read out of the count, and two
  // demos' marks of one address say nothing of each other.
  test('is marked by a secret, alike for one connection and never by its address', async () => {
    const mark = await markOf('203.0.113.7', 'one')
    expect(mark).toMatch(/^[0-9a-f]{64}$/)
    expect(await markOf('203.0.113.7', 'one')).toBe(mark)
    expect(await markOf('203.0.113.8', 'one')).not.toBe(mark)
    expect(await markOf('203.0.113.7', 'another')).not.toBe(mark)
  })
})
