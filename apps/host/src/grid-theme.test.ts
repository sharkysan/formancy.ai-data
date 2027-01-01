import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import { ROOM_GRID } from './grid-theme.js'

/*
 * The grid in the room (0047): AG Grid is recoloured only through its theme
 * parameters, each a variable of the room's or an opaque mix of parameters
 * that are: the admin's palette, @formancy/themes/room.css, which the page
 * imports and no stylesheet here declares again (0096), so the grid moves
 * with the room. Those parameters are written as `--ag-*` on `.grid-bench`
 * in styles/grid-theme.css, because the grid loads static CSS and injects
 * none (0258). No stylesheet of the host's reaches into the grid: a rule on
 * an `.ag-*` class, or an `--ag-*` property outside that file, breaks in AG
 * Grid's minor releases and would be a second palette.
 *
 * Read from the code and the stylesheets, never from wording.
 */

const source = dirname(fileURLToPath(import.meta.url))
const styles = join(source, 'styles')

/** The variables a stylesheet declares at the start of a line. */
const declared = (file: string): string[] => [...readFileSync(file, 'utf8').matchAll(/^\s*(--[\w-]+):/gm)].map((match) => String(match[1]))

/** The room's variables: the admin's palette as formancy publishes it, and the two font stacks the page's own room.css adds. */
const ROOM = new Set([...declared(createRequire(import.meta.url).resolve('@formancy/themes/room.css')), ...declared(join(styles, 'room.css'))])

/** Every value in the parameters that is a string, with the path it is at. */
function strings(value: unknown, at: string): Array<[string, string]> {
  if (typeof value === 'string') return [[at, value]]
  if (typeof value !== 'object' || value === null) return []
  return Object.entries(value).flatMap(([key, inner]) => strings(inner, `${at}.${key}`))
}

describe("the grid's theme parameters", () => {
  // A literal colour is one the palette guard cannot see: the grid would
  // drift from the room the first time the room moves. `browserColorScheme`
  // and a border's `style` are keywords, not colours; a mix's `ref` and
  // `onto` name parameters.
  test('are room variables, or mixes of parameters that are', () => {
    const named = new Set(Object.keys(ROOM_GRID))
    const loose = strings(ROOM_GRID, 'params').filter(([at, value]) => {
      if (at === 'params.browserColorScheme') return value !== 'light'
      if (at.endsWith('Border.style')) return value !== 'solid'
      if (/\.(ref|onto)$/.test(at)) {
        const target: unknown = ROOM_GRID[value as keyof typeof ROOM_GRID]
        return !named.has(value) || typeof target !== 'string' || !/^var\(--/.test(target)
      }
      const variable = /^var\((--[\w-]+)\)$/.exec(value)?.[1]
      return variable === undefined || !ROOM.has(variable)
    })
    expect(ROOM.size).toBeGreaterThan(5)
    expect(loose).toEqual([])
  })

  // The focused cell is drawn by the range-selection border, which defaults
  // to the accent: violet, the room's colour for what a person acts on. The
  // room's focus is teal, and the gate measures it against both rows.
  test("draw the focus in the room's teal", () => {
    expect(ROOM_GRID.rangeSelectionBorderColor).toBe('var(--server)')
    expect(ROOM_GRID.focusShadow).toEqual({ spread: 2, color: 'var(--server)' })
  })
})

/** `--ag-background-color` for `backgroundColor`, as AG Grid names a parameter. */
function agVariable(name: string): string {
  return `--ag-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`
}

function agRef(name: string): string {
  return `var(${agVariable(name)})`
}

/**
 * One ROOM_GRID value as AG Grid 37 writes it into CSS (ag-stack
 * `colorValueToCss`, `lengthValueToCss`, `borderValueToCss`,
 * `shadowValueToCss`). A string is passed through; a number that is not a
 * weight is pixels.
 */
function agCssValue(name: string, value: unknown): string {
  if (value === false && (name.endsWith('Border') || name.endsWith('Shadow'))) return 'none'
  if (value === true && name.endsWith('Border')) return `solid ${agRef('borderWidth')} ${agRef('borderColor')}`
  if (typeof value === 'string') return value
  if (typeof value === 'number') return name.endsWith('Weight') || name.endsWith('Scale') ? String(value) : `${String(value)}px`
  if (typeof value !== 'object' || value === null) throw new Error(`${name} is not a theme parameter AG Grid writes to CSS`)
  if ('ref' in value) {
    if (typeof value.ref !== 'string') throw new Error(`${name} is not a theme parameter AG Grid writes to CSS`)
    const colour = agRef(value.ref)
    if (!('mix' in value) || value.mix === undefined) return colour
    if ('onto' in value && value.onto !== undefined && typeof value.onto !== 'string') {
      throw new Error(`${name} is not a theme parameter AG Grid writes to CSS`)
    }
    const onto = 'onto' in value && typeof value.onto === 'string' ? agRef(value.onto) : 'transparent'
    return `color-mix(in srgb, ${onto}, ${colour} ${String(Number(value.mix) * 100)}%)`
  }
  if ('spread' in value || (name.endsWith('Shadow') && 'color' in value)) {
    const shadow = value as { offsetX?: number; offsetY?: number; radius?: number; spread?: number; color?: string }
    return `${String(shadow.offsetX ?? 0)}px ${String(shadow.offsetY ?? 0)}px ${String(shadow.radius ?? 0)}px ${String(shadow.spread ?? 0)}px ${shadow.color ?? agRef('foregroundColor')}`
  }
  if ('style' in value || 'width' in value || 'color' in value) {
    const border = value as { style?: string; width?: number; color?: string }
    const width = border.width === undefined ? agRef('borderWidth') : `${String(border.width)}px`
    return `${border.style ?? 'solid'} ${width} ${border.color ?? agRef('borderColor')}`
  }
  throw new Error(`${name} is not a theme parameter AG Grid writes to CSS`)
}

/** The declarations styles/grid-theme.css must hold for ROOM_GRID, one a line. */
function roomGridDeclarations(): string[] {
  return Object.entries(ROOM_GRID).map(([name, value]) => `${agVariable(name)}: ${agCssValue(name, value)};`)
}

/** Every stylesheet under src/, host.css and the files it imports included, by its path from src/. */
function stylesheets(): string[] {
  return readdirSync(source, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.css'))
}

// The theme is the only way in: a rule of the host's that selected an AG Grid
// class would recolour it behind the guard above, and break silently when AG
// Grid renames its classes. `--ag-*` is written in one file, as custom
// properties on the well, which the static CSS inherits (0258). Every
// stylesheet under src/, so host.css, which imports the others, is read too
// (watched failing with a `.grid-bench .ag-cell` rule in styles/records.css,
// and in host.css).
test("no stylesheet of the host's reaches into the grid", () => {
  const files = stylesheets()
  expect(files).toContain('host.css')
  expect(files).toContain('styles/grid-theme.css')
  const reaching = files.flatMap((file) =>
    readFileSync(join(source, file), 'utf8')
      .replaceAll(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter((line) => /\.ag-/.test(line) || (file !== 'styles/grid-theme.css' && /--ag-/.test(line)))
      .map((line) => `${file}: ${line.trim()}`),
  )
  expect(reaching).toEqual([])
})

// The stylesheet is ROOM_GRID converted as AG Grid converts a parameter: a
// declaration that drifted would draw a colour the room did not choose, and
// a missing one would leave Quartz's default.
test('styles/grid-theme.css holds ROOM_GRID as AG Grid writes it to CSS', () => {
  const text = readFileSync(join(styles, 'grid-theme.css'), 'utf8')
  const declared = [...text.matchAll(/^\s*(--ag-[\w-]+:\s*[^;]+;)/gm)].map((match) => String(match[1]).replaceAll(/\s+/g, ' '))
  expect(declared.slice(0, roomGridDeclarations().length)).toEqual(roomGridDeclarations())
  expect(declared.slice(roomGridDeclarations().length)).toEqual(['--ag-wrapper-border: none;', '--ag-wrapper-border-radius: 0px;'])
})

// The page loads the static CSS and asks for a static theme: a Theming API
// theme would inject style elements that style-src 'self' refuses (0258).
test('the page loads AG Grid’s static CSS, and the grid asks for a static theme', () => {
  const main = readFileSync(join(source, 'main.tsx'), 'utf8')
  const theme = readFileSync(join(source, 'grid-theme.ts'), 'utf8')
  expect(main).toContain("import 'ag-grid-community/css/ag-grid.css'")
  expect(theme).toContain('staticCssTheme(')
  expect(theme).not.toContain('themeQuartz')
})
