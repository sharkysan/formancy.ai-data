import { afterEach, describe, expect, test } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import type { Said } from './leave.js'
import { Words } from './words.js'

/*
 * How a sentence of the page's names a record (0218): by the key the list
 * shows it by, and never by its token, which only a request carries. Read
 * from the element the sentence is drawn in, since whether a word is set as
 * code is in no accessible name.
 */

afterEach(cleanup)

function drawn(said: Said): { text: string | null; code: Array<string | null> } {
  const { container } = render(<Words said={said} />)
  return { text: container.textContent, code: [...container.querySelectorAll('code')].map((element) => element.textContent) }
}

describe('Words', () => {
  // The list shows an order as 38: a heading that called it `k1:38`, or set
  // 38 as code, would name it as nobody at a desk does.
  test("a record is the list's key, as plain text", () => {
    expect(drawn(['Delete Order ', { record: 'k1:38' }, '?'])).toEqual({ text: 'Delete Order 38?', code: [] })
    expect(drawn(['Order line ', { record: 'k1:1,2' }])).toEqual({ text: 'Order line 1, 2', code: [] })
    expect(drawn(['Town ', { record: 'k1:Z~00FCrich' }])).toEqual({ text: 'Town Zürich', code: [] })
  })

  // Text a person typed, or an id, may start as a token does. Cut on its
  // looks, a product called k1:38 would be said to be called 38.
  test('text and a code are said as they are, whatever they look like', () => {
    expect(drawn(['Name: ', 'k1:38', ', in ', { code: 'k1:38' }])).toEqual({ text: 'Name: k1:38, in k1:38', code: ['k1:38'] })
  })
})
