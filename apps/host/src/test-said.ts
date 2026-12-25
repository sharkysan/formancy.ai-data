import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Said } from './leave.js'
import { Words } from './words.js'

/*
 * A sentence of the page's as a person reads it: what `Words` draws, as
 * text. Read off the component itself, so that no test has a reading of its
 * own that could disagree with the page about what a record is called.
 */
export function saidText(said: Said): string {
  const drawn = document.createElement('p')
  drawn.innerHTML = renderToStaticMarkup(createElement(Words, { said }))
  return drawn.textContent ?? ''
}
