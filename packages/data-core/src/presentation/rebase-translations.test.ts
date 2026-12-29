import type { FormSchema } from '@formancy/spec'
import { describe, expect, test } from 'vitest'
import { addColumn, col, dropColumn, ORDER, snapshot } from '../drift/fixture.js'
import { generateForm } from '../generate/generate.js'
import type { ObjectMeta } from '../metadata.js'
import { presentationShapeProblems } from './apply.js'
import { rebasePresentation } from './rebase.js'
import type { FormTranslation } from './translations.js'
import type { PresentationOverrides } from './types.js'
import { EMPTY_PRESENTATION } from './types.js'

/*
 * A form's words in further languages carried to a regenerated form (0242):
 * each goes where what it is for goes, and what is lost is said once for
 * each language. Over the drift fixture's order, regenerated from a changed
 * database as the rebase's own cases are.
 */

const VIEW = { name: 'Paid', filter: [{ field: 'paid', op: 'equals' as const, value: 'true' }], sort: [] }

function words(language: string, over: Partial<FormTranslation> = {}): FormTranslation {
  return {
    language,
    title: `Auftrag ${language}`,
    group: 'Verkauf',
    fields: [
      { field: 'customer', label: 'Kunde' },
      { field: 'order_date', label: 'Datum' },
      { field: 'paid', label: 'Bezahlt' },
    ],
    sections: [{ anchor: { label: 'Order', occurrence: 0 }, label: 'Auftrag' }],
    states: [{ state: 'placed', label: 'Aufgegeben' }],
    views: [{ view: 'Paid', name: 'Bezahlt' }],
    ...over,
  }
}

function regenerate(translations: FormTranslation[], after: (objects: ObjectMeta[]) => void = () => {}, before: (objects: ObjectMeta[]) => void = () => {}) {
  const old = generateForm(snapshot(before), ORDER)
  const next = generateForm(snapshot(after), ORDER)
  const presentation: PresentationOverrides = { ...EMPTY_PRESENTATION, views: [VIEW], translations }
  const rebased = rebasePresentation({ base: old.form, presentation, bindings: old.bindings }, { base: next.form, bindings: next.bindings })
  expect(presentationShapeProblems(rebased.presentation)).toEqual([])
  return rebased
}

describe('a form’s words in another language, regenerated', () => {
  // The studio's Generate again and a regeneration after drift: a form
  // whose German was gone after either would be translated twice. Watched
  // failing with the translations left out of the carried presentation.
  test('are carried as they are where nothing they are for changed', () => {
    const { presentation, conflicts } = regenerate([words('de'), words('fr')])
    expect(presentation.translations).toEqual([words('de'), words('fr')])
    expect(conflicts).toEqual([])
  })

  // A key renumbers when a colliding column comes or goes (0030), and the
  // German of the second column must not land on the first. Watched failing
  // with each word kept under its old key.
  test('follow the column a field stands for, not its key', () => {
    // Read before `order_date`, the added column takes its key and leaves it the number.
    const collides = (objects: ObjectMeta[]) => {
      addColumn(objects, 'order', col('order date', 'date', { kind: 'date' }, { nullable: true }))
      const order = objects.find((object) => object.ref.name === 'order') as ObjectMeta
      const added = order.columns.pop() as ObjectMeta['columns'][number]
      order.columns.splice(1, 0, added)
      for (const [index, column] of order.columns.entries()) column.ordinal = index + 1
    }
    const { presentation, form } = regenerate([words('de', { fields: [{ field: 'order_date', label: 'Datum' }] })], collides)
    const key = keyOf(form, 'order_date')
    expect(presentation.translations?.[0]?.fields).toEqual([{ field: key, label: 'Datum' }])
    expect(key).toBe('order_date_2')
  })

  // What is gone is said once for each language, after the field and the
  // view themselves are: five languages and forty words would otherwise be
  // two hundred lines over the one that matters. Watched failing with a
  // conflict for each word.
  test('are dropped with what they were for, and said once for each language', () => {
    const { presentation, conflicts } = regenerate([words('de'), words('fr', { views: [{ view: 'Paid', name: 'Payées' }] })], (objects) => {
      dropColumn(objects, 'order', 'paid')
      dropColumn(objects, 'order', 'order_date')
    })
    expect(conflicts.map((conflict) => [conflict.kind, conflict.message])).toEqual([
      ['view-dropped', 'View “Paid” names paid, which is not in the regenerated form, so it was dropped.'],
      ['translation-dropped', 'The words in de for field order_date, field paid and view “Paid” were dropped: the regenerated form does not have them.'],
      ['translation-dropped', 'The words in fr for field order_date, field paid and view “Paid” were dropped: the regenerated form does not have them.'],
    ])
    expect(presentation.translations?.map(({ language, fields, views }) => ({ language, fields, views }))).toEqual([
      { language: 'de', fields: [{ field: 'customer', label: 'Kunde' }], views: undefined },
      { language: 'fr', fields: [{ field: 'customer', label: 'Kunde' }], views: undefined },
    ])
  })

  // A language that is left with nothing is no entry, and one that lost
  // nothing says nothing.
  test('leave no language that has nothing left to say', () => {
    const only: FormTranslation = { language: 'it', fields: [{ field: 'paid', label: 'Pagato' }] }
    const { presentation, conflicts } = regenerate([only, { language: 'de', title: 'Auftrag' }], (objects) => dropColumn(objects, 'order', 'paid'))
    expect(presentation.translations).toEqual([{ language: 'de', title: 'Auftrag' }])
    expect(conflicts.filter((conflict) => conflict.kind === 'translation-dropped').map((conflict) => conflict.message)).toEqual([
      'The words in it for field paid were dropped: the regenerated form does not have it.',
    ])
  })
})

/** The key of the field over `column` once regenerated: the one whose label the generator took from it. */
function keyOf(form: FormSchema, column: string): string | undefined {
  return form.model.fields.find((field) => field.key.startsWith(column) && field.key !== column)?.key
}
