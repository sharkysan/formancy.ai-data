import type { ReactElement } from 'react'
import { STILL } from './server-did.js'
import { useMedia } from './use-media.js'

/**
 * The page's one sign that it waits for the server (0231): a ring that
 * turns, beside words that say what for, and never alone -- a screen reader
 * hears the words, so the ring is hidden from it. Under
 * `prefers-reduced-motion: reduce` it is not drawn and the words stand
 * alone; the preference is read here and by no `@media` rule, for
 * server-did.tsx's reason.
 */
export function Ring(): ReactElement | null {
  return useMedia(STILL) ? null : <span className="ring" aria-hidden="true" />
}
