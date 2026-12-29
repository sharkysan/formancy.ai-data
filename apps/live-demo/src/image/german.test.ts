import { formGroup, inLanguage, statesOf, translationProblems, translationShapeProblems } from '@formancy/data-core'
import type { FormTranslation } from '@formancy/data-core'
import { describe, expect, test } from 'vitest'
import { DEMO_FORMS } from '../personas.js'
import { inGerman } from './german.js'
import { demoBundles } from './test-snapshots.js'

/**
 * The demo's forms in German (0244): that every word a person reads of one
 * has its German, asked of the forms and never of a list kept beside them,
 * and that each word is for something its form has. The forms are what the
 * generator makes of the demo's tables, without a database
 * (test-snapshots.ts); publish.integration.test.ts publishes the same from
 * the real ones. Whether the German is what an office says is review's.
 */
const BUNDLES = demoBundles()
type Bundle = (typeof BUNDLES)[number]['bundle']

/** Each word of `translation`, wherever it stands, between brackets: what is outside them afterwards was in no translation. */
function marked(translation: FormTranslation): FormTranslation {
  const SAID = new Set(['title', 'group', 'label', 'description', 'name', 'confirm', 'done'])
  const walk = (value: unknown, key: string, inside: boolean): unknown => {
    if (typeof value === 'string') return SAID.has(key) && !inside ? `⟦${value}⟧` : value
    if (Array.isArray(value)) return value.map((each) => walk(each, key, inside))
    if (typeof value !== 'object' || value === null) return value
    // An anchor names a section by the generator's label, which is a name there and no word.
    return Object.fromEntries(Object.entries(value).map(([own, held]) => [own, walk(held, own, inside || own === 'anchor')]))
  }
  return walk(translation, '', false) as FormTranslation
}

/** What a German reader is shown of `bundle` that has no German: the form's own words, wherever its document has one, the group it is listed under, its states, its views and its actions'. */
function untranslated(bundle: Bundle): string[] {
  const translations = bundle.presentation.translations?.map(marked) ?? []
  const { form, presentation, bindings, policy } = inLanguage({ ...bundle, presentation: { ...bundle.presentation, translations } }, 'de-CH')
  const said: Array<[where: string, word: string | undefined]> = [
    ['title', form.title],
    ['group', formGroup(presentation.group, bindings.root, bundle.snapshot.kind) ?? undefined],
    ...(presentation.views ?? []).map((view): [string, string] => ['view', view.name]),
    ...statesOf(policy).map((held): [string, string | undefined] => ['state', presentation.states?.find(({ state }) => state === held)?.label ?? held]),
    ...(bindings.actions ?? []).map((action): [string, string] => [`action ${action.name}`, 'no action of the demo’s has German']),
  ]
  // Whatever the document says to a person, and wherever: a label, help text, a message a rule shows.
  const words = (value: unknown, where: string): void => {
    if (Array.isArray(value)) for (const [index, each] of value.entries()) words(each, `${where}/${String(index)}`)
    else if (typeof value === 'object' && value !== null)
      for (const [key, held] of Object.entries(value)) {
        if (['label', 'description', 'placeholder', 'message', 'help'].includes(key)) said.push([`${where}/${key}`, held as string])
        else words(held, `${where}/${key}`)
      }
  }
  words(form.model, 'model')
  words(form.logic ?? {}, 'logic')
  words(form.layouts ?? [], 'layouts')
  return said.flatMap(([where, word]) => (word === undefined || /^⟦.+⟧$/.test(word) ? [] : [`${where}: ${word}`]))
}

describe('the demo forms in German', () => {
  test('are asked of every form the image publishes', () => {
    expect(BUNDLES.map(({ id }) => id)).toEqual(DEMO_FORMS.map(({ id }) => id))
  })

  // A page in German around "Order date" is the half page 0241 kept out of
  // the demo: a column added to a table, or a view to a list, would bring one
  // back a word at a time.
  test.each(BUNDLES.map(({ id, bundle }) => [id, bundle] as const))('%s has German for every word a person reads of it', (_id, bundle) => {
    expect(untranslated(bundle)).toEqual([])
  })

  // The case above with nothing to say of a form it should refuse would hold nothing.
  test('and a word taken out is found', () => {
    const order = BUNDLES.find(({ id }) => id === 'order')?.bundle as Bundle
    const [german] = order.presentation.translations as [FormTranslation]
    const without = (less: Partial<FormTranslation>): Bundle => ({ ...order, presentation: { ...order.presentation, translations: [{ ...german, ...less }] } })
    const date = german.fields?.filter(({ field }) => field !== 'order_date') ?? []
    expect(untranslated(without({ fields: date }))).toEqual([expect.stringContaining('Order date')])
    expect(untranslated(without({ states: german.states?.slice(1) ?? [] }))).toEqual(['state: draft'])
    expect(untranslated(without({ views: german.views?.slice(1) ?? [] }))).toEqual(['view: To ship'])
    expect(untranslated(without({ sections: german.sections?.slice(1) ?? [] }))).toEqual([expect.stringContaining('Order')])
    const { group: _group, ...ungrouped } = german
    expect(untranslated({ ...order, presentation: { ...order.presentation, translations: [ungrouped] } })).toEqual(['group: Sales'])
  })

  // What the server refuses a publish for (0242), asked before a build is
  // spent on it: a word for a field the form lost, a list in another order,
  // two views of one name.
  test.each(BUNDLES.map(({ id, bundle }) => [id, bundle] as const))('%s has none for anything it has not', (_id, bundle) => {
    expect(translationShapeProblems(bundle.presentation.translations)).toEqual([])
    expect(translationProblems(bundle)).toEqual([])
  })

  // Built over the real tables, the image must stop at a word nobody wrote,
  // naming it, and at one for a column that went: published without, the
  // demo would be half in English and nothing would have failed.
  test('refuse a form with a word that has no German, and German for what the form has not', () => {
    const bundle = BUNDLES.find(({ id }) => id === 'delivery')?.bundle as Bundle
    const bindings = {
      ...bundle.bindings,
      fields: bundle.bindings.fields.map((field) => (field.field === 'carrier' ? { ...field, column: 'haulier' } : field)),
    }
    expect(() => inGerman('delivery', { ...bundle, bindings })).toThrow(
      'delivery: the demo has no German for the field over haulier; and German for the field over carrier, which the form has not',
    )
    const fields = bundle.form.model.fields.map((field) => (field.key === 'carrier' ? { ...field, description: 'Who takes it.' } : field))
    expect(() => inGerman('delivery', { ...bundle, form: { ...bundle.form, model: { ...bundle.form.model, fields } } })).toThrow(
      'no German for the help text of the field over carrier',
    )
    expect(() => inGerman('order', bundle)).toThrow('order: the demo has no German for')
  })

  // A state is read in the list as an option of its field, and on a button
  // as a state, "Als geliefert markieren": two words for one would have a
  // clerk look for the one they pressed.
  test('call a state in the list what they call it on the button that moves to it', () => {
    const stated = BUNDLES.filter(({ bundle }) => bundle.policy.transitions !== undefined)
    expect(stated.map(({ id }) => id)).toEqual(['order', 'firm-order', 'firm-de-order'])
    for (const { bundle } of stated) {
      const [german] = bundle.presentation.translations as [FormTranslation]
      const listed = german.fields?.find(({ field }) => field === bundle.policy.transitions?.field)?.options ?? []
      expect(german.states?.toSorted((a, b) => (a.state < b.state ? -1 : 1))).toEqual(
        listed.map(({ value, label }) => ({ state: value, label })).toSorted((a, b) => (a.state < b.state ? -1 : 1)),
      )
    }
  })

  // The two firms trade in one language and not in the same words: an
  // Offerte is an Angebot over the border (0222), and each firm's own list
  // of what it holds says its own.
  test('say what each firm’s people say', () => {
    const titleOf = (id: string) => BUNDLES.find((each) => each.id === id)?.bundle.presentation.translations?.[0]?.title
    expect(['firm-quotation', 'firm-de-quotation', 'firm-work-report', 'firm-de-work-report'].map(titleOf)).toEqual([
      'Offerte',
      'Angebot',
      'Arbeitsrapport',
      'Arbeitsbericht',
    ])
    const german = JSON.stringify(BUNDLES.filter(({ id }) => id.startsWith('firm-de-')).map(({ bundle }) => bundle.presentation.translations))
    expect(german).not.toMatch(/Offert|Rapport|verrechn/i)
  })

  // A Swiss reader is served these words as they stand, and Switzerland writes no ß (0244): a word that needs one is another word here.
  test('have no ß', () => {
    expect(BUNDLES.filter(({ bundle }) => JSON.stringify(bundle.presentation.translations).includes('ß')).map(({ id }) => id)).toEqual([])
  })
})
