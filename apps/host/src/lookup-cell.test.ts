import { describe, expect, test } from 'vitest'
import { createFormText } from '@formancy/core/words'
import { AT_REST, failedSaid, keyed, leavingWith, refusedSaid, shownOptions, sideOf, statusOf, typed } from './lookup-cell.js'
import type { Typing } from './lookup-cell.js'

/*
 * A lookup edited in its cell (0181), decided once in lookup-cell.ts and
 * asked by the cell's combobox (lookup-editor.tsx): what each key does
 * there, what leaving the cell writes into the record's engine -- a pick,
 * nothing, or no answer, and never text a person typed -- what the list
 * offers, what the cell says in the form's own words, and on which side of
 * its cell the list hangs. Framework-neutral and asked of no server, so
 * this file needs no database: the combobox on a real server, on both
 * engines, is grid-lookup-cell.test.tsx's.
 */

const VALUES = ['k1:1', 'k1:2', 'k1:3']
const text = createFormText({ locale: '' })
const open = (over: Partial<Typing> = {}): Typing => ({ ...AT_REST, open: true, ...over })

describe('what a key does in a lookup’s cell (0181)', () => {
  // The arrows open the list where it is closed, on the stored answer as the
  // form's typeahead does, and move the active option where it is open,
  // never past either end. A list that opened on nothing would make the
  // first arrow a wasted press; one that wrapped would leave a person who
  // held the key on the wrong end.
  test('the arrows open the list on the stored answer, and move the active option within it', () => {
    expect(keyed(AT_REST, { key: 'ArrowDown' }, VALUES, 'k1:2')).toEqual({ kind: 'list', typing: open({ active: 'k1:2' }) })
    expect(keyed(AT_REST, { key: 'ArrowDown' }, VALUES, null)).toEqual({ kind: 'list', typing: open({ active: 'k1:1' }) })
    expect(keyed(AT_REST, { key: 'ArrowUp' }, VALUES, null)).toEqual({ kind: 'list', typing: open({ active: 'k1:3' }) })
    expect(keyed(open({ active: 'k1:1' }), { key: 'ArrowDown' }, VALUES, null)).toEqual({ kind: 'list', typing: open({ active: 'k1:2' }) })
    expect(keyed(open({ active: 'k1:3' }), { key: 'ArrowDown' }, VALUES, null)).toEqual({ kind: 'list', typing: open({ active: 'k1:3' }) })
    expect(keyed(open({ active: 'k1:1' }), { key: 'ArrowUp' }, VALUES, null)).toEqual({ kind: 'list', typing: open({ active: 'k1:1' }) })
  })

  // Home, End, Page Up and Page Down are the list's while it shows options,
  // and the box's caret keys while it does not: a list that took Home from
  // a closed box would leave a person unable to go back to the start of
  // what they typed.
  test('Home, End, Page Up and Page Down are the list’s while it shows, the box’s otherwise', () => {
    const many = Array.from({ length: 30 }, (_, index) => `k1:${String(index + 1)}`)
    expect(keyed(open({ active: 'k1:2' }), { key: 'Home' }, VALUES, null)).toEqual({ kind: 'list', typing: open({ active: 'k1:1' }) })
    expect(keyed(open(), { key: 'End' }, VALUES, null)).toEqual({ kind: 'list', typing: open({ active: 'k1:3' }) })
    expect(keyed(open({ active: 'k1:1' }), { key: 'PageDown' }, many, null)).toEqual({ kind: 'list', typing: open({ active: 'k1:11' }) })
    expect(keyed(open({ active: 'k1:5' }), { key: 'PageUp' }, many, null)).toEqual({ kind: 'list', typing: open({ active: 'k1:1' }) })
    expect(keyed(AT_REST, { key: 'Home' }, VALUES, null)).toEqual({ kind: 'input' })
    expect(keyed(open(), { key: 'End' }, [], null)).toEqual({ kind: 'input' })
  })

  // Enter on an option the person moved to picks it and keeps the edit, as
  // the form's typeahead keeps its field: the next Enter ends the edit and
  // saves the row (0179). Enter over a list with nothing active closes it,
  // as the form's does; and with no list shown it is the row's Enter.
  test('Enter picks the active option and keeps the edit; with none, it closes the list; with no list, it is the row’s', () => {
    expect(keyed(open({ active: 'k1:2' }), { key: 'Enter' }, VALUES, null)).toEqual({ kind: 'pick', value: 'k1:2', typing: AT_REST })
    expect(keyed(open({ query: 'Mus' }), { key: 'Enter' }, VALUES, null)).toEqual({ kind: 'list', typing: { query: 'Mus', open: false, active: null } })
    expect(keyed(AT_REST, { key: 'Enter' }, VALUES, null)).toEqual({ kind: 'hand', key: 'end', leaving: { kind: 'keep' } })
  })

  // Escape closes an open list -- and gives up what was typed, as the
  // form's does -- before it is the row's; the row's Escape puts back what
  // the field held when the edit began (0179). A first Escape that ended
  // the edit would throw away a pick a person only meant to close the list on.
  test('Escape closes the list and drops the typing first, and then gives the cell up', () => {
    expect(keyed(open({ query: 'Mus', active: 'k1:1' }), { key: 'Escape' }, VALUES, null)).toEqual({ kind: 'list', typing: AT_REST })
    expect(keyed({ ...AT_REST, query: 'Mus' }, { key: 'Escape' }, VALUES, null)).toEqual({ kind: 'list', typing: AT_REST })
    expect(keyed(AT_REST, { key: 'Escape' }, VALUES, null)).toEqual({ kind: 'hand', key: 'cancel', leaving: { kind: 'keep' } })
  })

  // Tab and Shift+Tab always go on as 0179's do, the list open or not:
  // left to the browser they would put the keyboard in the list, which
  // scrolls and so is a Tab stop, or past the grid with the edit left
  // open. They take the option the person moved to, where the list shows one.
  test('Tab and Shift+Tab take the option moved to and go on; with none, they keep the value', () => {
    expect(keyed(open({ active: 'k1:3' }), { key: 'Tab' }, VALUES, null)).toEqual({ kind: 'hand', key: 'next', leaving: { kind: 'pick', value: 'k1:3' } })
    expect(keyed(open({ active: 'k1:3' }), { key: 'Tab', shift: true }, VALUES, null)).toEqual({
      kind: 'hand',
      key: 'back',
      leaving: { kind: 'pick', value: 'k1:3' },
    })
    expect(keyed(open(), { key: 'Tab' }, VALUES, null)).toEqual({ kind: 'hand', key: 'next', leaving: { kind: 'keep' } })
  })

  // Any other key is the box's: typing, which the box's own change hears.
  test('a character is the box’s, and typing opens the list over the query with nothing active', () => {
    expect(keyed(open({ active: 'k1:1' }), { key: 'a' }, VALUES, null)).toEqual({ kind: 'input' })
    expect(typed('Mus')).toEqual({ query: 'Mus', open: true, active: null })
  })
})

describe('what leaving a lookup’s cell writes (0181)', () => {
  // Free text is never an answer, as in the form's typeahead: only an
  // option picked sets the value, and a box left blank clears it. A cell
  // that wrote what was typed would store a label as a key, which the
  // server refuses as no member of the lookup.
  test('a pick is written, a blank box clears, nothing typed keeps, and other text is refused', () => {
    expect(leavingWith(open({ active: 'k1:2' }), VALUES)).toEqual({ kind: 'pick', value: 'k1:2' })
    expect(leavingWith(AT_REST, VALUES)).toEqual({ kind: 'keep' })
    expect(leavingWith({ ...AT_REST, query: '  ' }, VALUES)).toEqual({ kind: 'clear' })
    expect(leavingWith({ ...AT_REST, query: 'Zzz' }, VALUES)).toEqual({ kind: 'refused' })
    // An active option the list no longer shows -- a later answer left it out -- is no pick.
    expect(leavingWith(open({ active: 'k1:9', query: 'Mu' }), VALUES)).toEqual({ kind: 'refused' })
    expect(leavingWith({ query: null, open: false, active: 'k1:2' }, VALUES)).toEqual({ kind: 'keep' })
  })

  // What the cell says on the grid's line is the form's own sentence, after
  // the field's label: a person who read one in the form reads the same.
  test('the line’s words are the form’s', () => {
    expect(refusedSaid('Customer', text)).toBe(`Customer keeps its answer. ${text('error.option')}`)
    expect(failedSaid('Customer', text)).toBe(`Customer: ${text('options.failed')}`)
  })
})

describe('what a lookup’s cell offers and says (0181)', () => {
  // The stored answer first where the page does not hold it, as the form's
  // typeahead lists it: otherwise Down on a cell whose customer is past the
  // first page would open on nothing.
  test('the stored answer is listed first where the page does not hold it', () => {
    const rows = [
      { value: 'k1:1', label: 'Muster AG' },
      { value: 'k1:2', label: 'Zweite Kundin AG' },
    ]
    expect(shownOptions({ value: 'k1:9', label: 'Later 09' }, rows)).toEqual([{ value: 'k1:9', label: 'Later 09' }, ...rows])
    expect(shownOptions({ value: 'k1:2', label: 'Zweite Kundin AG' }, rows)).toEqual(rows)
    expect(shownOptions(null, rows)).toEqual(rows)
  })

  // A page that goes on, a withheld row and a search out are said as the
  // form's typeahead says them (formancy's optionsStatus); an open list with
  // nothing in it says so; a failure is the line's, and the list's status
  // says nothing of it, so it is heard once.
  test('the status is the form’s typeahead’s, and a failure is left to the line', () => {
    const base = { open: true, busy: false, failed: false, query: 'Fir', shown: 50, completeness: { kind: 'complete' as const } }
    expect(statusOf(text, { ...base, completeness: { kind: 'more', shown: 50 } })).toBe(text('options.more', { count: 50 }))
    expect(statusOf(text, { ...base, completeness: { kind: 'withheld', withheld: 2 } })).toBe(text('options.withheld', { count: 2 }))
    expect(statusOf(text, { ...base, busy: true })).toBe(text('options.searching'))
    expect(statusOf(text, { ...base, shown: 0 })).toBe(text('options.noMatch'))
    expect(statusOf(text, { ...base, failed: true, shown: 0 })).toBe('')
    expect(statusOf(text, { ...base, open: false, completeness: { kind: 'more', shown: 50 } })).toBe('')
  })
})

describe('where a lookup’s list hangs (0181)', () => {
  // Below its cell where the list fits there or has the more room, above
  // where it does not: a list hung where it was cut off would hide the
  // options a person arrows to.
  test('below where it fits, above where there is more room, and never past the room it has', () => {
    expect(sideOf({ below: 400, above: 100, wanted: 256 })).toEqual({ side: 'below', room: 256 })
    expect(sideOf({ below: 120, above: 400, wanted: 256 })).toEqual({ side: 'above', room: 256 })
    expect(sideOf({ below: 120, above: 90, wanted: 256 })).toEqual({ side: 'below', room: 120 })
    expect(sideOf({ below: 300, above: 900, wanted: 256 })).toEqual({ side: 'below', room: 256 })
  })
})
