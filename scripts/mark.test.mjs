import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'

// formancy's mark on the three pages (0248): beside the page's name, from
// the app's own src/mark.svg, which Vite writes into the script as a data:
// address, and in the browser's tab, as one in index.html. The pages'
// policies allow images as data: alone, so an icon that named a file would
// be asked for and refused, and the tab stay empty with nothing said.

const ROOT = join(import.meta.dirname, '..')
const APPS = ['examples', 'host', 'studio']
const read = (path) => readFileSync(join(ROOT, path), 'utf8')

/** An SVG without what two writings of one drawing may differ in: the quotes, and the space between elements. */
const drawing = (svg) => svg.trim().replaceAll('"', "'").replace(/>\s+</g, '><')

/** The address of a page's icon, null where it names none. */
const icon = (html) => /<link rel="icon"[^>]* href="([^"]*)"/.exec(html)?.[1] ?? null

describe('formancy’s mark', () => {
  // Three copies, since an app imports nothing of another's: one redrawn
  // alone would be another mark on one page of three.
  test('is one drawing in all three apps', () => {
    const marks = APPS.map((app) => drawing(read(`apps/${app}/src/mark.svg`)))
    expect(new Set(marks).size).toBe(1)
    expect(marks[0]).toMatch(/^<svg .*<rect .*<\/svg>$/)
  })

  test.each(APPS)('is the icon of apps/%s, in the page itself and no file its policy would refuse', (app) => {
    const address = icon(read(`apps/${app}/index.html`))
    expect(address).toMatch(/^data:image\/svg\+xml,/)
    expect(drawing(decodeURIComponent(address.slice(address.indexOf(',') + 1)))).toBe(drawing(read(`apps/${app}/src/mark.svg`)))
  })
})
