import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'

/**
 * The admin's palette, worn from formancy rather than copied (0096).
 *
 * CLAUDE.md asks each UI to wear formancy.ai's admin.css variables. Until
 * formancy 0.6.0 an application's stylesheet was not a package, so each app
 * here copied them, and this guard held the copies to each other while
 * nothing held them to upstream. 0.6.0 publishes the palette as
 * `@formancy/themes/room.css` (formancy.ai 0178), the file upstream's admin
 * imports itself; so every app imports it, and the palette is the release
 * this repository pins (0002). What this holds is that nobody copies it again:
 * a stylesheet here that declares one of its variables would draw a room of
 * its own over upstream's, quietly.
 *
 * And that nothing is drawn beside it (0214): a colour an app writes itself
 * stays as it was when upstream's palette moves, as some ninety did in the
 * dark room when 0.17.0 made it light -- white washes, dark wells, ink for a
 * light accent -- and each of them was unreadable or invisible after.
 *
 * Which apps wear it is derived, never listed: every app under apps/ whose
 * own stylesheets read one of room.css's variables. A fourth app that draws
 * with the palette is held without anybody editing this.
 */
const repo = join(dirname(fileURLToPath(import.meta.url)), '..')

/** room.css as the apps resolve it: from an app's own dependencies, at the version pnpm installed. */
const ROOM = createRequire(join(repo, 'apps', 'host', 'package.json')).resolve('@formancy/themes/room.css')

/** Installed, built or measured, never written. */
const SKIP = new Set(['node_modules', 'dist', 'coverage'])

/** Every `.css` file under `directory`, as a path from the repository root and its text. */
function stylesheets(directory) {
  const found = []
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (SKIP.has(entry.name) || entry.name.startsWith('.')) continue
      const full = join(current, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.isFile() && entry.name.endsWith('.css')) found.push({ path: relative(repo, full).replaceAll('\\', '/'), text: readFileSync(full, 'utf8') })
    }
  }
  walk(directory)
  return found
}

/** A stylesheet's text with its comments removed, so a variable named in prose is neither declared nor read. */
function code(text) {
  return text.replaceAll(/\/\*[\s\S]*?\*\//g, '')
}

/** The custom properties a stylesheet declares, anywhere in it. */
function declared(text) {
  return [...code(text).matchAll(/(--[\w-]+)\s*:/g)].map(([, name]) => String(name))
}

const variables = [...new Set(declared(readFileSync(ROOM, 'utf8')))]

/** A colour written out: a hex value, a colour function that names one, or the two words this room could be drawn with. */
const LITERAL = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\([^)]*\)|(?<![\w-])(?:white|black)(?![\w-])/gi

/** Black at an alpha: a shadow is black in any room, and how much of it shows is the page's. */
const SHADE = /^rgba?\(0,? 0,? 0 ?[/,]/

/**
 * What is on the paper, not in the room: the sheet itself, white under every
 * theme, and the examples' own sentence on it.
 */
const PAPER = new Set(['.sheet', '.problem'])

/** The colours a stylesheet writes itself off the paper, each with the rule it is in. */
function written(text) {
  return [...code(text).matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selector, body]) =>
    PAPER.has(selector.trim())
      ? []
      : [...body.matchAll(/:([^;]*)/g)]
          .flatMap(([, value]) => value.match(LITERAL) ?? [])
          .filter((colour) => !SHADE.test(colour))
          .map((colour) => `${selector.trim()} ${colour}`),
  )
}

/** Every app's directory, with the room's variables its own stylesheets read. */
const apps = readdirSync(join(repo, 'apps'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => {
    const sheets = stylesheets(join(repo, 'apps', entry.name, 'src'))
    const reads = variables.filter((name) => sheets.some(({ text }) => code(text).includes(`var(${name})`)))
    return { app: `apps/${entry.name}`, sheets, reads }
  })
const wearing = apps.filter(({ reads }) => reads.length > 0)

describe("the admin's palette", () => {
  // A guard on the guard: every check below is vacuous over a room.css that
  // declares nothing, or over no app. The variables every app draws with, and
  // the three apps that draw with them today.
  test('is read from the formancy release this repository pins, and worn by the apps', () => {
    expect(variables).toEqual(expect.arrayContaining(['--ground', '--text', '--muted', '--client', '--server']))
    expect(wearing.map(({ app }) => app)).toEqual(expect.arrayContaining(['apps/examples', 'apps/studio', 'apps/host']))
  })

  // An app that reads the variables without importing room.css draws with
  // nothing: every colour falls back to the browser's, which no check of
  // its own stylesheet sees. Imported from the entry before the app's own
  // stylesheet, as the theme is, so the app's rules come after the palette.
  test('is imported by every app that draws with it, before its own stylesheet', () => {
    const missing = wearing.flatMap(({ app }) => {
      const entry = readFileSync(join(repo, app, 'src', 'main.tsx'), 'utf8')
      const room = entry.indexOf("import '@formancy/themes/room.css'")
      const own = entry.search(/import '\.\/[^']+\.css'/)
      if (room === -1) return [`${app}/src/main.tsx does not import @formancy/themes/room.css`]
      return own !== -1 && own < room ? [`${app}/src/main.tsx imports its own stylesheet before room.css`] : []
    })
    expect(missing).toEqual([])
  })

  // The failure this prevents is the copy coming back: a muted grey darkened
  // in one app to fix a contrast finding, and the same room quietly becoming
  // two, one of them nobody upstream knows about. Said as each stylesheet and
  // the variable it declares, so a failure names what to remove.
  test('is declared by no stylesheet of any app', () => {
    const copied = apps.flatMap(({ sheets }) =>
      sheets.flatMap(({ path, text }) =>
        declared(text)
          .filter((name) => variables.includes(name))
          .map((name) => `${path} ${name}`),
      ),
    )
    expect(copied).toEqual([])
  })

  // What moved with the palette and what did not: 0.17.0 made the room
  // light, and every white wash, dark well and dark ink an app had written
  // itself stayed, white on white and dark on dark. A shade is a mix of the
  // room's own text, so it moves with it.
  test('is all the apps draw the room with: no stylesheet writes a colour of its own', () => {
    const own = wearing.flatMap(({ sheets }) => sheets.flatMap(({ path, text }) => written(text).map((found) => `${path} ${found}`)))
    expect(own).toEqual([])
    expect(written('.a { box-shadow: 0 1px rgb(0 0 0 / 18%); color: var(--text); white-space: nowrap }')).toEqual([])
    expect(written('.a { background: rgb(255 255 255 / 5%); color: #06050d; border-color: white }')).toEqual([
      '.a rgb(255 255 255 / 5%)',
      '.a #06050d',
      '.a white',
    ])
  })

  // The browser draws its own bar in the page's theme-color, on a phone and
  // in an installed page, and reads it from the document before any
  // stylesheet, so it cannot be a variable: it is room.css's ground, written
  // out, and stayed the dark one when the ground became light.
  test("is what each page's browser bar is drawn in", () => {
    const ground = /--ground\s*:\s*([^;]+);/.exec(code(readFileSync(ROOM, 'utf8')))?.[1]?.trim()
    const bars = wearing.map(({ app }) => [app, /<meta name="theme-color" content="([^"]*)"/.exec(readFileSync(join(repo, app, 'index.html'), 'utf8'))?.[1]])
    expect(bars).toEqual(wearing.map(({ app }) => [app, ground]))
  })
})
