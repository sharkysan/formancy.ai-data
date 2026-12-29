import { afterEach, describe, expect, test } from 'vitest'
import { sentence } from '@formancy/data-core'
import { speak } from './language.js'
import { tSentence } from './say.js'

/*
 * What the page did not write, said in its language (0243). Which sentences
 * have German, and that it has the English's gaps, is
 * scripts/server-texts.test.mjs's; that every refusal the client hands on is
 * asked for here, data-client's words.test.ts; here, what is said of one.
 */
afterEach(() => speak('en'))

const refused = sentence("Another file is being made from this form's database. Try again in a moment.")

describe('a sentence the page did not write', () => {
  test('is German under its English, or under its text with its values in the gaps', () => {
    speak('de', [])
    expect(tSentence({ message: 'No such record.' })).toBe('Diesen Datensatz gibt es nicht.')
    expect(tSentence(refused)).toMatch(/^Aus der Datenbank dieses Formulars wird gerade eine andere Datei erstellt\./)
    expect(tSentence(sentence('No form is called {id}.', { id: 'order' }))).toBe('Es gibt kein Formular „order“.')
  })

  // The reader of a German page with a German keyboard: told in English what to type, they are not told.
  test('says how to write a number', () => {
    speak('de', [])
    expect(tSentence(sentence('Write numbers with a point and no separators: {number}.', { number: '1000.50' }))).toBe(
      'Schreiben Sie Zahlen mit Punkt und ohne Trennzeichen, zum Beispiel 1000.50.',
    )
  })

  // A server of a later release says something the page has no words for, or fills other gaps. A gap left open would be
  // drawn as "undefined", and nothing said at all would leave a person with a save that did nothing.
  test('is English where the page has no words for it, or not every value', () => {
    speak('de', [])
    expect(tSentence({ message: 'A sentence of a later release.' })).toBe('A sentence of a later release.')
    expect(tSentence({ message: 'No form is called order.', said: { text: 'No form is called {id}.', values: { form: 'order' } } })).toBe(
      'No form is called order.',
    )
    // Looked up in an object: a name every object has is no sentence of the server's.
    expect(tSentence({ message: 'constructor' })).toBe('constructor')
  })

  // A value is somebody's, whatever it is spelled like: read again for gaps, or respelled as Swiss German is, it would be another.
  test('leaves a value as it is', () => {
    speak('de', ['de-CH'])
    expect(tSentence(sentence('It asks what your view “{view}” asks.', { view: 'Straße {view}' }))).toBe('Sie zeigt dasselbe wie Ihre Ansicht «Straße {view}».')
    expect(tSentence(sentence('The file would be larger than {max} MB. Search for fewer records and try again.', { max: 16 }))).toMatch(
      /^Die Datei wäre grösser als 16 MB\./,
    )
  })

  test('is as the server sent it on an English page', () => {
    expect(tSentence(sentence('No form is called {id}.', { id: 'order' }))).toBe('No form is called order.')
  })
})
