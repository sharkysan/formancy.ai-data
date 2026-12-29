import { describe, expect, test } from 'vitest'
import { languageOf } from './language.js'

/**
 * Which language the demo's Worker answers a request in (0244): the page
 * says its own in the address, as it does to the server (0242).
 */
const asked = (query: string): string => languageOf(new URL(`https://formancy.ai/data/demo/session${query}`))

describe('the language of a request', () => {
  // The page sends the language it speaks, and the browser's tag for it is
  // what the server is sent beside it: one read and not the other would
  // answer half a page in each.
  test('is the one it asks in, whatever its region and its case', () => {
    expect(['?language=de', '?language=de-CH', '?language=DE-at', '?language=en', '?language=en-GB'].map(asked)).toEqual(['de', 'de', 'de', 'en', 'en'])
  })

  // A page older than this one asks for none, and a browser may be set to
  // one the demo has no words in: the visitor is answered, in English, and
  // never refused a sign-in for it.
  test('is English where it asks for none, for one the demo has not, or for what is none', () => {
    for (const query of ['', '?language=', '?language=it', '?language=dea', '?language=de_CH', '?language=%00', `?language=${'de-'.repeat(40)}x`, '?lang=de'])
      expect(asked(query), query).toBe('en')
  })
})
