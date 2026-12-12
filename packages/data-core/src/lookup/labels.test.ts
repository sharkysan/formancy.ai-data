import { describe, expect, test } from 'vitest'
import { formatLabel } from './label.js'
import { LABEL_IGNORED, labelMatches, labelQuery, labelSkeleton } from './labels.js'
import type { FoundRow } from './rows.js'
import { encodeKeyToken } from './token.js'
import type { LookupConfig, LookupDisplayType, LookupKeyType } from './types.js'

/*
 * A lookup's options found by their labels (0184): the skeletons the
 * database narrows by, and the exact decision `formatLabel` makes over what
 * it read.
 * The adapters' lookups suites hold the statements on both engines, under a
 * collation that merges case and accents, through the shared LABEL_PARITY.
 */

const INT32: LookupKeyType = { kind: 'integer', min: '-2147483648', max: '2147483647' }
const NAME: LookupKeyType = { kind: 'text', maxLength: 200, lengthUnit: 'utf16-code-units', fixedLength: false }
const FLAG: LookupDisplayType = { kind: 'boolean' }

/** A firm, labelled by its name and its city, keyed by its tenant and number. */
const FIRM: LookupConfig = {
  source: 'erp-sales-order-fk-order-firm',
  foreignKey: 'fk_order_firm',
  target: { schema: 'sales', name: 'firm' },
  targetColumns: [
    { name: 'tenant_id', type: INT32 },
    { name: 'firm_no', type: INT32 },
  ],
  display: [
    { name: 'name', type: NAME },
    { name: 'city', type: NAME },
  ],
  search: [{ name: 'name', type: NAME }],
  sort: [
    { column: 'tenant_id', direction: 'asc', nulls: 'last' },
    { column: 'firm_no', direction: 'asc', nulls: 'last' },
  ],
  maxPageSize: 50,
}

const tokenOf = (...key: string[]): string => {
  const encoded = encodeKeyToken(key)
  if (!encoded.ok) throw new Error(encoded.message)
  return encoded.token
}
const firm = (number: string, name: string | null, city: string | null): FoundRow => ({ key: ['1', number], display: [name, city] })

/** What each label names, as `labelMatches` answers it over `found`, asked as the adapter would ask it. */
function matched(labels: readonly string[], found: readonly FoundRow[], config: LookupConfig = FIRM): Record<string, string> {
  const query = labelQuery(config, labels, 100)
  return Object.fromEntries(
    labelMatches(config, labels, query, found).map((match) => [match.label, match.found === 'one' ? `one ${match.token}` : match.found]),
  )
}

describe('a label matched exactly', () => {
  // A label is what `formatLabel` makes of a row: each display value
  // cleaned, so two names that differ by a run of spaces or a space at the
  // end are one label, and a person offered both could not tell them apart;
  // and nothing folds case, so `ACME AG` and `Acme AG` are two. A database's
  // equality does neither: SQL Server's case-insensitive collation is one
  // `ACME AG` and `Acme AG`, and a trimmed compare is one `Acme AG` and
  // ` Acme AG` but two `Acme AG` and `Acme  AG`. Watched failing with the
  // labels compared case folded (`Acme AG · Bern` named two), and with each
  // row's values joined as read, uncleaned (`Acme AG · Zürich` named none).
  test('names two rows whose labels differ only by whitespace runs, and one of two that differ by case', () => {
    const found = [
      firm('1', 'Acme  AG', 'Zürich'),
      firm('2', ' Acme AG\t', 'Zürich'),
      firm('3', 'ACME AG', 'Bern'),
      firm('4', 'Acme AG', 'Bern'),
      firm('5', 'Müller AG', 'Bern'),
      firm('6', 'Muller AG', 'Bern'),
    ]
    expect(matched(['Acme AG · Zürich', 'Acme AG · Bern', 'ACME AG · Bern', 'Müller AG · Bern', 'muller ag · bern'], found)).toEqual({
      'Acme AG · Zürich': 'several',
      'Acme AG · Bern': `one ${tokenOf('1', '4')}`,
      'ACME AG · Bern': `one ${tokenOf('1', '3')}`,
      'Müller AG · Bern': `one ${tokenOf('1', '5')}`,
      'muller ag · bern': 'none',
    })
  })

  // A cell a label can never be -- a run of spaces, a space at an end, a
  // tab -- names nothing, though a trimmed or folded compare would find the
  // row it resembles; and it is never asked of the database. Watched failing
  // with each cell cleaned before it was compared: `Acme  AG · Bern` named
  // firm 4.
  test('names nothing for a cell no label can be, and asks the database nothing for it', () => {
    const found = [firm('4', 'Acme AG', 'Bern')]
    expect(matched(['Acme  AG · Bern', ' Acme AG · Bern', 'Acme AG · Bern ', 'Acme\tAG · Bern', ''], found)).toEqual({
      'Acme  AG · Bern': 'none',
      ' Acme AG · Bern': 'none',
      'Acme AG · Bern ': 'none',
      'Acme\tAG · Bern': 'none',
      '': 'none',
    })
    expect(labelQuery(FIRM, ['Acme  AG · Bern', ' Acme AG · Bern', ''], 100).labels).toEqual([])
  })

  // The separator is text a value may hold: `A · B` in Zürich and `A` in
  // `B · C` are both labelled `A · B · C`, and only the label tells, not a
  // split of it. Watched failing with the cell's parts between separators
  // matched each on its own: `A · B · C` was not several.
  test('compares the whole label, so a display value holding the separator is matched as the label it makes', () => {
    const found = [firm('7', 'A · B', 'C'), firm('8', 'A', 'B · C'), firm('9', 'A · B', null)]
    expect(matched(['A · B · C', 'A · B'], found)).toEqual({ 'A · B · C': 'several', 'A · B': `one ${tokenOf('1', '9')}` })
  })

  // A NULL or blank display value is skipped, never an empty slot: `Solo`
  // with no city is labelled `Solo`, and a cell `Solo · ` is no label.
  // Watched failing with a row's values joined as read, a blank one kept:
  // `Duo` named nothing.
  test('skips a NULL or blank display value, as the label skips it', () => {
    const found = [firm('10', 'Solo', null), firm('11', 'Duo', '  ')]
    expect(matched(['Solo', 'Duo', 'Solo · '], found)).toEqual({ Solo: `one ${tokenOf('1', '10')}`, Duo: `one ${tokenOf('1', '11')}`, 'Solo · ': 'none' })
  })

  // A row with nothing to show is labelled by its key, which the person
  // reads in the select; so a cell holding that is the row's label, and
  // its skeleton is the key's values run together, which the statement
  // reads a row's key for as well as its display values.
  test('names a row labelled by its key', () => {
    const found = [firm('12', null, null), firm('13', 'Twelve', null)]
    expect(matched(['1 · 12'], found)).toEqual({ '1 · 12': `one ${tokenOf('1', '12')}` })
    expect(labelQuery(FIRM, ['1 · 12'], 100).skeletons).toEqual(['112'])
  })

  // Two options bear the label, and the person meant one: no guess, the
  // line says so. A row whose key no token can hold is not an option, as a
  // page of options leaves it out, so it never makes a label ambiguous.
  // Watched failing with the first row found taken: `Twin` named firm 14.
  test('names several where two options bear the label, and never counts a row no token can hold', () => {
    const found = [firm('14', 'Twin', null), firm('15', 'Twin', null), { key: ['1', 'x'.repeat(200)], display: ['Single', null] }, firm('16', 'Single', null)]
    expect(matched(['Twin', 'Single'], found)).toEqual({ Twin: 'several', Single: `one ${tokenOf('1', '16')}` })
  })

  // More candidates than one statement reads, and the rows not read could
  // bear any label asked: each is said too many, never guessed from the
  // rows that were read. Watched failing with the bound unread: each label
  // answered from the rows read, `Solo` one.
  test('says too many of every label where the statement read past its bound', () => {
    const query = labelQuery({ ...FIRM, maxPageSize: 1 }, ['Twin', 'Solo'], 100)
    expect(query.limit).toBe(2)
    const found = [firm('14', 'Twin', null), firm('10', 'Solo', null), firm('15', 'Twin', null)]
    expect(labelMatches(FIRM, ['Twin', 'Solo'], query, found).map((match) => match.found)).toEqual(['too-many', 'too-many'])
    expect(labelMatches(FIRM, ['Twin', 'Solo'], query, found.slice(0, 2)).map((match) => match.found)).toEqual(['one', 'one'])
  })

  // Each label is answered once, in the order asked, however often it was.
  test('answers each label once, in the order asked', () => {
    expect(labelMatches(FIRM, ['Solo', 'Twin', 'Solo'], labelQuery(FIRM, ['Solo', 'Twin', 'Solo'], 100), []).map((match) => match.label)).toEqual([
      'Solo',
      'Twin',
    ])
  })
})

describe('the skeletons a label is read for', () => {
  // The statement misses no row bearing a label only where every
  // character `formatLabel` replaces, collapses or trims is one a skeleton
  // leaves out: one more, and a row whose name holds it is read for a
  // skeleton it does not have, and is missed. Held against this runtime's
  // Unicode, so a release adding a space to `\s` fails here, not in a
  // person's file. Watched failing with U+3000 and the C1 controls left out:
  // U+0080 named first.
  test('leave out every control and every character \\s matches, and the separator', () => {
    const missing: string[] = []
    for (let point = 0; point <= 0x10ffff; point += 1) {
      if (point >= 0xd800 && point <= 0xdfff) continue
      const character = String.fromCodePoint(point)
      if ((/\s/u.test(character) || /\p{Cc}/u.test(character)) && !LABEL_IGNORED.includes(character))
        missing.push(`U+${point.toString(16).toUpperCase().padStart(4, '0')}`)
    }
    expect(missing).toEqual([])
    expect(LABEL_IGNORED).toContain('·')
  })

  // What the statement relies on: one of a row's skeletons -- its display
  // values, and its key, each run together as read, LABEL_IGNORED taken
  // out -- is the skeleton of the label `formatLabel` makes of it,
  // whatever each value holds: every ignored character inside a value, at
  // its ends, alone, and a value of the separator. Watched failing with
  // the separator's `·` kept: the first row, `A`, NUL, `B` beside NUL, `C`,
  // NUL, was read for `AB·C`, where its values run together are `ABC`.
  test('are what a row bearing the label has, whatever its values hold', () => {
    const rows: Array<{ display: Array<string | null>; key: string[] }> = []
    for (const character of LABEL_IGNORED) {
      rows.push({ display: [`A${character}B`, `${character}C${character}`], key: ['1', '2'] })
      rows.push({ display: [character, null], key: [`K${character}`, '7'] })
    }
    rows.push({ display: ['A · B', ' · '], key: ['1', '3'] }, { display: [null, null], key: ['', ' '] })
    for (const row of rows) {
      const asked = labelQuery(FIRM, [formatLabel(row.display, row.key)], 100).skeletons ?? []
      const read = [labelSkeleton(row.display.map((value) => value ?? '').join('')), labelSkeleton(row.key.join(''))]
      expect(
        read.some((skeleton) => asked.includes(skeleton)),
        JSON.stringify(row),
      ).toBe(true)
    }
  })

  // Each label's skeleton once, and `—`, which a row with nothing to show
  // and a blank key bears, read for as itself and as nothing. Past what
  // the adapter may bind, none: the statement reads the rows under the
  // filters, up to its bound, rather than one too many parameters for SQL
  // Server, which refuses more than 2,098. Watched failing with the budget
  // unread: three skeletons where two may be bound.
  test('are each label’s once, `—` as itself and as nothing, and none past what the adapter may bind', () => {
    expect(labelQuery(FIRM, ['Acme AG · Zürich', 'Acme AG Zürich', '—'], 100)).toEqual({
      labels: ['Acme AG · Zürich', 'Acme AG Zürich', '—'],
      skeletons: ['AcmeAGZürich', '—', ''],
      limit: 150,
    })
    expect(labelQuery(FIRM, ['Solo', 'Duo', 'Trio'], 2)).toEqual({ labels: ['Solo', 'Duo', 'Trio'], skeletons: null, limit: 150 })
  })

  // A display value of a kind whose label the engine does not spell as its
  // canonical text -- a boolean, a float, a time, a timestamp -- is no text
  // a statement can read for its label, so no label of such a lookup
  // narrows: its statement reads the rows under the filters, up to its
  // bound. Watched failing with the boolean's column read as text: `true`
  // would be looked for in a column that reads `1` on SQL Server.
  test('are none where a display column is not of a key’s kind', () => {
    const flagged: LookupConfig = { ...FIRM, display: [...FIRM.display, { name: 'active', type: FLAG }] }
    expect(labelQuery(flagged, ['Acme AG · true'], 100)).toEqual({ labels: ['Acme AG · true'], skeletons: null, limit: 50 })
  })
})
