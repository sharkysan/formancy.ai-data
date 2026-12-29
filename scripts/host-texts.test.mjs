import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { entries, sources, strings, unsaid } from './host-texts.mjs'

/*
 * What the host page says is said through apps/host/src/say.ts, English where
 * it is said and German under those words (0241). That a text has German is
 * the type check's to hold; here, that no text goes round it, and that the
 * German is of a text the page still says.
 */
const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'host', 'src')
const texts = entries(src)
const english = new Set(texts.map(([, text]) => text))
const read = (file) => readFileSync(join(src, file), 'utf8')
const gaps = (text) => [...text.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort()

describe('the host page says nothing that is not put into its language', () => {
  // A sentence drawn as it is written stays English in a German page, and nothing else fails.
  test('no source of the page holds words that are no text of say.ts', () => {
    const left = sources(src).flatMap((file) => unsaid(file, read(file), english).map(({ line, text }) => `${file}:${String(line)} ${text}`))
    expect(left).toEqual([])
  })

  // The check itself, or a page with no text left would pass because nothing is seen.
  test.each([
    ['a word in the markup', '<p>Saved</p>', ['Saved']],
    ['a sentence in an attribute', '<nav aria-label="Pages" />', ['Pages']],
    ['a sentence built from parts', 'const said = `Opened ${name}.`', ['`Opened ${name}.`']],
    ['a sentence kept in a constant', "const SAID = 'Nothing was sent.'", ['Nothing was sent.']],
    ['one text of two in a choice', "const said = t(a ? 'Undo' : b) + ' Now.'", ['Now.']],
  ])('sees %s', (_, source, expected) => {
    expect(unsaid('page.tsx', source, new Set()).map(({ text }) => text)).toEqual(expected)
  })

  test.each([
    ['a text', "const said = t('Nothing was sent.')"],
    ['a constant that is a text', "const SAID = 'Undo'"],
    ['a class', '<p className="notice text">{said}</p>'],
    ['a key that was pressed', "const enters = event.key === 'Enter'"],
    ['an error for whoever wrote the call', "throw new Error('The pane has no guard.')"],
    ['a name in code', '<code>k1:38</code>'],
    ['an address that is asked', 'const answer = await fetch(`${base}/session?language=${language()}`)'],
  ])('leaves %s', (_, source) => {
    expect(unsaid('page.tsx', source, new Set(['Undo']))).toEqual([])
  })
})

describe('the German of the host page', () => {
  // The files are spread into one: of two translations of one text the later would win, whichever was meant.
  test('has each text once', () => {
    const files = new Map()
    for (const [file, text] of texts) files.set(text, [...(files.get(text) ?? []), file])
    expect([...files].filter(([, where]) => where.length > 1)).toEqual([])
  })

  // A gap the German leaves out drops a record's name or a number, and one it has besides is drawn as "undefined".
  test('has the gaps of the English, but for the two that name a button under its form’s heading', () => {
    const others = texts.filter(([, text, german]) => gaps(text).join() !== gaps(german).join()).map(([, text]) => text)
    expect(others).toEqual(['New {title}|a row', 'New {title} starts the first one.'])
  })

  // A sentence reworded in English leaves its German behind under the old words.
  test('is of texts the page still says', () => {
    const said = new Set(sources(src).flatMap((file) => [...strings(file, read(file))]))
    expect([...english].filter((text) => !said.has(text))).toEqual([])
  })
})
