import { CELLS } from './cells.js'
import { COMMON } from './common.js'
import { FRAME } from './frame.js'
import { LINES } from './lines.js'
import { LISTS } from './lists.js'
import { MANY } from './many.js'
import { RECORD } from './record.js'
import { ROWS } from './rows.js'
import { SERVER } from './server.js'

/*
 * The page in German, under the English it is said in (say.ts): the people
 * who read it are addressed as Sie, as formancy's own German does (its
 * FORM_WORDS_DE), and in its spelling; say.ts writes ss for ß and «» for „“
 * where the browser asks for Swiss German.
 *
 * A form's title stands in these sentences as the document has it, and its
 * gender is not known: so "Auftrag (neu)" and never "Neuer Auftrag".
 */
export const GERMAN = { ...COMMON, ...FRAME, ...LISTS, ...CELLS, ...RECORD, ...ROWS, ...MANY, ...LINES } as const

/** What the page did not write and says (0243): found by a sentence that comes from elsewhere, so no text of the page's compiles against it. */
export const GERMAN_SERVER: Readonly<Record<string, string>> = SERVER
