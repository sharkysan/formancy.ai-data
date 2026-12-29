import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { entries, gaps } from './host-texts.mjs'
import { copied, copies, heard, LEFT, loaded, readSentences, saidTexts, sentences } from './server-texts.mjs'

/*
 * The sentences a person at the host page reads and the page did not write
 * have German, and the German is of sentences still said (0243). A refusal
 * reworded in the server, or a new one, is English on a German page, and
 * every other suite reads the page in English.
 */
const german = entries(join(import.meta.dirname, '..', 'apps', 'host', 'src'), ['server.ts'])
const texts = new Set(german.map(([, english]) => english))
const spoken = readSentences()

describe('a sentence a person reads that the page did not write', () => {
  // Said in English in the middle of a German page, and by nothing else that fails.
  test('has German, or is left with a reason', () => {
    expect(spoken.filter(({ text }) => !texts.has(text) && !LEFT.has(text)).map(({ at, text }) => `${at} ${text}`)).toEqual([])
  })

  // Put together where it is said, it carries no text a translation could be found by: `sentence()` makes both (data-core's sentence.ts).
  test('is one text, with its gaps named', () => {
    expect(spoken.filter(({ text, whole }) => !whole && !LEFT.has(text)).map(({ at, text }) => `${at} ${text}`)).toEqual([])
  })

  // A sentence copied by its message is in English for everybody, whatever its text was: `sentenceOf` hands on both.
  test('is handed on with what it is made of', () => {
    expect(copied()).toEqual([])
    expect(copies('route.ts', "send({ code: 'gone', message: read.message })").map(({ text }) => text)).toEqual(['read.message'])
    expect(copies('route.ts', "refuse('gone', read.message)").map(({ text }) => text)).toEqual(['read.message'])
  })
})

describe('the German of the server’s sentences', () => {
  // A sentence reworded in English leaves its German behind under the old words.
  test('is of sentences still said', () => {
    const said = saidTexts()
    expect([...texts].filter((text) => !said.has(text))).toEqual([])
  })

  // A reason to leave a sentence outlives the sentence, and would excuse the next one of the same words.
  test('is not left out for a sentence nobody says', () => {
    const said = new Set(spoken.map(({ text }) => text))
    expect([...LEFT.keys()].filter((text) => !said.has(text))).toEqual([])
    expect([...LEFT.keys()].filter((text) => texts.has(text))).toEqual([])
  })

  // The files are spread into nothing here: of two in one file the later would win, whichever was meant.
  test('has each sentence once, with the gaps of the English', () => {
    expect(german.length).toBe(texts.size)
    expect(german.filter(([, english, said]) => gaps(english).join() !== gaps(said).join())).toEqual([])
  })
})

describe('what is read', () => {
  // The modules are followed from the routes: a list that lost the planners would find nothing to translate and pass.
  test('is every module the routes and the client load, less the administrator’s', () => {
    const all = loaded()
    for (const path of ['routes/runtime-lines.ts', 'published.ts']) expect(heard()).toContain(`packages/data-server/src/${path}`)
    for (const path of ['records/plan.ts', 'records/filter-line.ts', 'policy/evaluate.ts', 'codecs/codec.ts', 'presentation/views.ts'])
      expect(heard()).toContain(`packages/data-core/src/${path}`)
    expect(heard()).toContain('packages/data-client/src/lines.ts')
    expect(all).toContain('packages/data-core/src/generate/generate.ts')
    expect(heard()).not.toContain('packages/data-core/src/generate/generate.ts')
    // A browse is the administrator's alone, and no route of the runtime plane loads it.
    expect(all).not.toContain('packages/data-core/src/records/browse.ts')
  })

  // The check itself, or a source it reads nothing of would pass.
  test.each([
    ['a refusal beside its code', "refuse('stale', 'It changed')", ['It changed']],
    ['a refusal in a body', "send({ code: 'gone', message: 'it is gone' })", ['it is gone']],
    ['a sentence kept in a constant', "const GONE = 'The record is gone.'", ['The record is gone.']],
    ['a text of `sentence()`, and each of two', "sentence(one ? '{n} row' : '{n} rows', { n })", ['{n} row', '{n} rows']],
    ['a table of texts with gaps', "const HELD = { key: '{field} as a key' }", ['{field} as a key']],
    ['a sentence put together', 'refuse(code, `No form is called ${id}.`)', ['No form is called ${id}.']],
  ])('sees %s', (_, source, expected) => {
    expect(sentences('route.ts', source).map(({ text }) => text)).toEqual(expected)
  })

  test.each([
    ['what no person causes', "refuse('invalid-request', 'The answers are an object of field keys and values.')"],
    ['a sentence with a gap under such a code', "refuse('invalid-request', sentence('{form} is named twice.', { form }))"],
    ['what is thrown', "throw new Error('The adapter did not return a column.')"],
    ['what is logged', "log.warn({ form }, 'A write was sent and its answer lost.')"],
    ['the shape of a body', "const SHAPE = 'Expected { record, version }.'"],
    ['what is compared', "const lower = sentence(op === 'lower' ? A : B, { field })"],
  ])('leaves %s', (_, source) => {
    expect(sentences('route.ts', source)).toEqual([])
  })
})
