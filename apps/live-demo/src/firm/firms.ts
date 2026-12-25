import type { FirmKind } from './model.js'
import { CREDITOR_REFERENCE, QR_REFERENCE } from './model.js'
import { GERMAN_WORDS } from './words-de.js'
import { SWISS_WORDS } from './words.js'

/*
 * The building services firms the demo's image holds: one near Bern (0215)
 * and one in Cologne (0222), each with its country's tax, coin, reference
 * and words. Their tables, their rules and how their rows are drawn are one
 * for both: deploy/demo/firm.sql, generate.ts and invariants.ts.
 *
 * The German seed is one of a few tried: what has waited longest there, which
 * a visitor meets first, is a hotel's order for a fitter's hours, filters and
 * valves, not a hairdresser's for thirty metres of pipe.
 */
export const FIRMS = {
  swiss: { schema: 'firm', seed: 0x5eed_0215, vat: 81, coin: 5, reference: QR_REFERENCE, opensOnBusiness: false, words: SWISS_WORDS },
  german: { schema: 'firm_de', seed: 0x5eed_0233, vat: 190, coin: 1, reference: CREDITOR_REFERENCE, opensOnBusiness: true, words: GERMAN_WORDS },
} as const satisfies Record<string, FirmKind>

export type FirmName = keyof typeof FIRMS

/** The firm called `name`; an error naming those there are, for any other. */
export function firmNamed(name: string | undefined): FirmKind {
  if (name !== undefined && Object.hasOwn(FIRMS, name)) return FIRMS[name as FirmName]
  throw new Error(`There is no firm ${JSON.stringify(name ?? '')}: ${Object.keys(FIRMS).join(' or ')}.`)
}
