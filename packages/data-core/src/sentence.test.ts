import { describe, expect, test } from 'vitest'
import { sentence, sentenceOf } from './sentence.js'

describe('a sentence and what it is made of', () => {
  // A sentence with no gap is found by itself: something beside it would be sent with every refusal and say nothing.
  test('without a gap is its message alone', () => {
    expect(sentence('No such record.')).toEqual({ message: 'No such record.' })
  })

  // The message is what every client before 0243 reads, and the text what a translation is found by: made apart, one could be mended without the other.
  test('with gaps is filled, and carries its text and its values as text', () => {
    expect(sentence('{form} holds at most {max} rows of this record; it would hold {held}.', { form: 'line', max: 5, held: 6 })).toEqual({
      message: 'line holds at most 5 rows of this record; it would hold 6.',
      said: { text: '{form} holds at most {max} rows of this record; it would hold {held}.', values: { form: 'line', max: '5', held: '6' } },
    })
  })

  // A gap said twice would be left open the second time by a replacement that stops at the first.
  test('fills a gap wherever it stands', () => {
    expect(sentence('{at} is given {field} as a value: {field} is a lookup.', { at: 'Column 1', field: 'customer' }).message).toBe(
      'Column 1 is given customer as a value: customer is a lookup.',
    )
  })

  // A label is an administrator's and a search a person's: read again for gaps, or as a replacement's `$&`, either would be drawn as something else.
  test('takes a value as it is, whatever it holds', () => {
    expect(sentence('{field} is named twice: keep one, not {other}.', { field: '{other}', other: '$& and {field}' }).message).toBe(
      '{other} is named twice: keep one, not $& and {field}.',
    )
  })

  test('its gaps are checked by the types', () => {
    // @ts-expect-error -- a gap left out would be drawn as "undefined"
    expect(sentence('No form is called {id}.').message).toBe('No form is called {id}.')
    // @ts-expect-error -- and so would one misspelt
    expect(sentence('No form is called {id}.', { form: 'order' }).message).toBe('No form is called undefined.')
  })
})

describe('a refusal’s sentence alone', () => {
  // Spread whole into an answer, a refusal would send its `ok` and whatever else it carries, a drift's columns among them.
  test('is the message, and what it is made of where it has a gap', () => {
    expect(sentenceOf({ ok: false, code: 'drift', message: 'No such record.' } as { message: string })).toEqual({ message: 'No such record.' })
    const said = sentence('No form is called {id}.', { id: 'order' })
    expect(sentenceOf({ code: 'unknown-form', ...said } as typeof said)).toEqual(said)
  })
})
