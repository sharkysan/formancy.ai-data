import { EventEmitter } from 'node:events'
import { describe, expect, test } from 'vitest'
import { stuck, walkStates } from './browser-walk.mjs'

/**
 * What a browser gate says of a step that never got where it was going,
 * over a page made of the events Playwright gives one. That a browser's
 * page gives them is the gates' own to show.
 */
const request = (method, path) => ({ method: () => method, url: () => `http://127.0.0.1:4000${path}` })

/** A page that says `lines`, and hands a case its events. */
const pageSaying = (lines) => Object.assign(new EventEmitter(), { evaluate: async () => lines })

describe('a state walked', () => {
  // A walk that measured a state before it was reached, or left one out,
  // passes a page nobody looked at.
  test('is reached and then measured, each in turn', async () => {
    const heard = []
    const states = ['one', 'two'].map((name) => [name, async () => void heard.push(`reach ${name}`)])
    await walkStates(pageSaying([]), states, async (_page, state) => void heard.push(`measure ${state}`))
    expect(heard).toEqual(['reach one', 'measure one', 'reach two', 'measure two'])
  })

  // The read nobody answered is the fact the two runs in WebKit left out:
  // named with the ones that were answered, or not at all, the third run
  // would say as little.
  test('that throws names the state, the requests still out and what the page said, after its own words', async () => {
    const page = pageSaying(['Opening k1:19.'])
    let clock = 0
    const read = request('POST', '/v1/forms/order/records/read')
    const step = async () => {
      const list = request('POST', '/v1/forms/order/records/list')
      const refused = request('GET', '/v1/forms')
      for (const sent of [list, refused, read]) page.emit('request', sent)
      page.emit('requestfinished', list)
      page.emit('requestfailed', refused)
      clock = 20_040
      throw new Error('locator.waitFor: Timeout 20000ms exceeded.')
    }
    const walk = walkStates(
      page,
      [['A record opened', step]],
      async () => {},
      () => clock,
    )
    await expect(walk).rejects.toThrow(
      'locator.waitFor: Timeout 20000ms exceeded.\n  in “A record opened”: unanswered: POST /v1/forms/order/records/read, sent 20 s before; the page said “Opening k1:19.”',
    )
  })

  // A closed page answers nothing: the step's own error must not be lost to
  // the question.
  test('says so where the page cannot be asked, and keeps the step’s own error', async () => {
    const page = Object.assign(new EventEmitter(), { evaluate: () => Promise.reject(new Error('Target page has been closed')) })
    const own = new Error('the step’s own')
    const thrown = await walkStates(page, [['Gone', () => Promise.reject(own)]], async () => {}).catch((error) => error)
    expect(thrown.cause).toBe(own)
    expect(thrown.message).toBe(`the step’s own\n  ${stuck('Gone', { unanswered: [], lines: null })}`)
    expect(stuck('Quiet', { unanswered: [], lines: [] })).toBe(
      'in “Quiet”: every request the page sent was answered or given up; the page’s status lines were empty',
    )
  })
})
