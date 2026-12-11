/**
 * The test environment the page needs: Angular's, as the examples page sets
 * it up, two corrections for what runs beside the page: the server, and
 * the live demo's Worker, and two for what jsdom does not lay out: the
 * height of AG Grid's viewport, and the box of a cell a popup editor is
 * open over.
 *
 * `@angular/compiler` first: the form component is compiled by the plugin,
 * but Angular's own injectables are still compiled just in time, and without
 * this every file that mounts Angular fails with "needs to be compiled using
 * the JIT compiler, but '@angular/compiler' is not available".
 */
import '@angular/compiler'
import { Buffer } from 'node:buffer'
import { webcrypto } from 'node:crypto'
import { getTestBed } from '@angular/core/testing'
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing'
import { configure } from '@testing-library/react'

getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting())

/*
 * The data server runs in this worker, through the real drivers, and Vitest's
 * jsdom environment replaces the global `Uint8Array` with jsdom's realm's. A
 * driver's Buffer is Node's, so `buffer instanceof Uint8Array` is false here
 * and nowhere else: the SQL Server adapter refused every rowversion as "did
 * not come back as a rowversion", and every update on SQL Server failed.
 * Node's own constructor is put back, read off Buffer, so the check means
 * what it means in the server's process. A browser has one realm, so the page
 * loses nothing it would have.
 */
Object.defineProperty(globalThis, 'Uint8Array', {
  value: (Object.getPrototypeOf(Buffer.prototype) as { constructor: unknown }).constructor,
  configurable: true,
  writable: true,
})

/*
 * The live demo's Worker runs in this worker too, in front of the server
 * (test-demo.ts), and signs a persona's token with WebCrypto, as it does on
 * Cloudflare. jsdom's `crypto` has `getRandomValues` and no `subtle`, so
 * every sign-in failed here as a start that failed. Node's Web Crypto is
 * put back: a browser has `subtle` on a page served over HTTPS, as the
 * demo's is, and its `getRandomValues` -- the one part the page itself
 * uses, for write ids -- is the same function.
 */
Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true, writable: true })

/*
 * jsdom lays nothing out: AG Grid's viewport (`.ag-grid-viewport`, its
 * `eGridViewport`) is 0 tall by its `clientHeight` and `offsetHeight`, as
 * every box is, but its computed `height` is "auto", which AG Grid 36.2.0
 * parses as the viewport's height (`checkBodyHeight`) and reads as NaN. NaN
 * is never the height read before, so every read said the height changed,
 * and AG Grid drew its rows again. Once PinnedRowModule is registered
 * (0180), every drawing says its pinned rows' height changed -- whether it
 * did or not, and with no row pinned -- and asks for another read in the
 * next animation frame: each grid on the page drew its rows at every frame
 * for as long as it was mounted, adding a box to the body and taking it
 * away each time to measure its scrollbar, and each of those changes ran
 * every `waitFor`'s query again. That took the thread this file's server
 * answers in too: CI run 46216215980 failed 26 tests in 11 files, a page
 * or a save not answered within fifteen seconds, and every file with a
 * grid ran slower (measured on 2026-11-30: a list of two rows arrived 6.6 s
 * after it was asked for, against 0.7 s without the module).
 *
 * The viewport's computed height is said as its other measures say it,
 * 0px, where jsdom says "auto". A browser says it too of a viewport drawn
 * nowhere -- a grid under an element the page hides -- which looped the
 * same way until the grid's theme said that height as 0px (grid-theme.ts's
 * `HIDDEN_VIEWPORT`); of a grid drawn it says a length, and nothing loops.
 * AG Grid puts none of its theme's CSS into jsdom, so here every viewport
 * is said as 0px, hidden or not, and that the theme's rule holds is the
 * browser gate's (scripts/browser/drilling.mjs). Nothing else reads it --
 * the other measures of the viewport AG Grid takes are its `clientHeight`
 * and `offsetHeight` -- so a height read once and never changing is all
 * this changes. grid-at-rest.test.tsx fails without it.
 */
const computedStyle = window.getComputedStyle.bind(window)
window.getComputedStyle = (element: Element, pseudo?: string | null): CSSStyleDeclaration => {
  const style = computedStyle(element, pseudo)
  if (style.height === 'auto' && element.classList.contains('ag-grid-viewport')) Object.defineProperty(style, 'height', { value: '0px' })
  return style
}

/*
 * jsdom lays nothing out, so every element's box is empty, and AG Grid
 * 36.2.0 keeps a popup it draws over a cell -- a lookup's combobox (0181)
 * -- on that cell by reading the cell's box every 200 ms while it is open
 * (ag-stack's `keepPopupPositionedRelativeTo`), and ends the edit when the
 * box is empty, as a browser gives the box of a cell no longer drawn.
 * Here every cell's is: without what follows, every case of
 * lookup-editor.test.tsx failed on 2026-12-11 but two -- a lookup the form
 * lists, which opens no combobox, and text naming no option -- the combobox
 * gone before the case was done with it. A cell AG Grid has a popup editor open over --
 * the one element with `ag-cell-popup-editing` -- is said to be drawn, one
 * pixel square at the window's corner, as it is drawn in a browser; every
 * other box is jsdom's. Where the popup sits, and what it covers, is the browser gate's
 * (scripts/browser/editing.mjs), and lookup-editor.tsx places nothing where
 * the cell has no height, which jsdom's never has.
 */
// eslint-disable-next-line @typescript-eslint/unbound-method -- called below with each element as its `this`, as the browser calls it
const boxOf = Element.prototype.getBoundingClientRect
Element.prototype.getBoundingClientRect = function drawn(this: Element): DOMRect {
  const box = boxOf.call(this)
  if (box.width > 0 || box.height > 0 || !this.classList.contains('ag-cell-popup-editing')) return box
  return { x: 0, y: 0, top: 0, left: 0, right: 1, bottom: 1, width: 1, height: 1, toJSON: () => ({}) }
}

/*
 * How long a `findBy` or a `waitFor` waits for the page by default: fifteen
 * seconds, the figure the files that name a wait of their own already use
 * (`ARRIVES`), and the studio's suite's default. Testing Library's own is
 * one second. On CI's hosted runner, with every other package's suite
 * beside it, AG Grid had not drawn the Customer column's filter box after
 * 1.4 seconds and lookup-box.test.tsx failed (pull request #188's run, on
 * a change to the studio alone); the files that render AG Grid directly
 * wait for it with the default. A failing wait only takes longer to say so.
 */
configure({ asyncUtilTimeout: 15_000 })
