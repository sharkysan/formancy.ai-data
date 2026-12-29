import { validateSchema } from '@formancy/spec/validate'
import { describe, expect, test } from 'vitest'
import { actionForm, ACTION_POLICY } from '../actions/test-actions.js'
import type { FormPolicy } from '../policy/types.js'
import { PG } from '../records/test-support.js'
import { applyPresentation, presentationShapeProblems } from './apply.js'
import { inLanguage } from './in-language.js'
import { statesOf } from './state-labels.js'
import type { FormTranslation, TranslatedForm } from './translations.js'
import { fitTranslations, fittingTranslations, TITLE_LIMIT, translationProblems, WORDS_LIMIT } from './translations.js'
import type { PresentationOverrides } from './types.js'
import { EMPTY_PRESENTATION } from './types.js'

/*
 * A form's words in further languages (0242), as data: their shape on every
 * read, and their fit to the form at a write. Over the order form the
 * actions' suites generate, its status held to moves, its notes given help
 * text, two views and the actions Ship and Close.
 */

const GENERATED = actionForm()
const PRESENTATION: PresentationOverrides = {
  ...EMPTY_PRESENTATION,
  fields: [{ field: 'notes', anchor: { kind: 'column', column: 'notes' }, description: 'Shown to the customer.' }],
  views: [
    { name: 'Open', filter: [{ field: 'status', op: 'equals', value: 'placed' }], sort: [] },
    { name: 'By amount', filter: [], sort: [{ field: 'amount', direction: 'desc' }] },
  ],
  actions: [
    { action: 'ship', done: 'On its way.' },
    { action: 'close', confirm: 'Close this order?', inputs: [{ input: 'reason', description: 'Kept with the order.' }] },
  ],
}
const MOVES: FormPolicy = {
  ...ACTION_POLICY,
  transitions: {
    field: 'status',
    moves: [
      { from: null, to: 'placed', roles: ['clerk'] },
      { from: 'placed', to: 'shipped', roles: ['clerk'] },
    ],
  },
}

function published(presentation: PresentationOverrides = PRESENTATION): TranslatedForm {
  const applied = applyPresentation(GENERATED.form, presentation, GENERATED.bindings)
  if (!applied.ok) throw new Error(applied.problems.join('; '))
  return { form: applied.form, base: GENERATED.form, bindings: GENERATED.bindings, presentation, states: statesOf(MOVES), grouped: true }
}

/** Every kind of word a translation has, each for something the form has, in its order. */
const GERMAN: FormTranslation = {
  language: 'de',
  title: 'Auftrag',
  group: 'Verkauf',
  fields: [
    { field: 'customer', label: 'Kunde' },
    { field: 'notes', label: 'Bemerkungen', description: 'Sieht der Kunde.' },
    {
      field: 'paid',
      label: 'Bezahlt',
      options: [
        { value: 'true', label: 'Ja' },
        { value: 'false', label: 'Nein' },
      ],
    },
  ],
  sections: [{ anchor: { label: 'Order', occurrence: 0 }, label: 'Auftrag' }],
  states: [
    { state: 'placed', label: 'Aufgegeben' },
    { state: 'shipped', label: 'Versandt' },
  ],
  views: [
    { view: 'Open', name: 'Offen' },
    { view: 'By amount', name: 'Nach Betrag' },
  ],
  actions: [
    { action: 'ship', label: 'Versenden', done: 'Unterwegs.' },
    { action: 'close', confirm: 'Diesen Auftrag schliessen?', inputs: [{ input: 'reason', label: 'Grund', description: 'Bleibt beim Auftrag.' }] },
  ],
}

const shape = (translations: unknown): string[] => presentationShapeProblems({ ...EMPTY_PRESENTATION, translations })
const misfits = (translations: readonly FormTranslation[], form: TranslatedForm = published()): string[] =>
  fitTranslations(translations, form).misfits.map((misfit) => misfit.problem)
const fit = (translation: Partial<FormTranslation>, form?: TranslatedForm): string[] => misfits([{ language: 'de', ...translation }], form)

describe('the shape of a form’s words in another language', () => {
  // What every read asks. Watched failing with `translations` no property of
  // a presentation: a form with German names was refused whole.
  test('is one entry for each language, with every kind of word', () => {
    expect(shape([GERMAN, { ...GERMAN, language: 'de-CH' }])).toEqual([])
  })

  // One spelling, as every part of a presentation has: none is the property
  // left out, one language is one entry, and a list or an entry that says
  // nothing is not there. Watched failing with each check left out in turn.
  test('has one spelling: nothing empty, nothing twice, nothing that says nothing', () => {
    expect(shape([])).toEqual(['translations: none; leave it out'])
    expect(shape({ de: {} })).toEqual(['/translations must be a list'])
    expect(shape([{ language: 'de' }])).toEqual(['/translations/0: says nothing; leave it out'])
    expect(
      shape([
        { language: 'de', title: 'Auftrag' },
        { language: 'de', title: 'Bestellung' },
      ]),
    ).toEqual(['/translations/1: de appears twice'])
    expect(shape([{ language: 'DE', title: 'Auftrag' }])).toEqual([
      '/translations/0/language must be a language, or a language and a region, spelled as "de" or "de-CH"',
    ])
    expect(shape([{ language: 'de', fields: [], views: [{ view: 'Open' }], sections: 'Order' }])).toEqual([
      '/translations/0/fields: names none; leave it out',
      '/translations/0/views/0: says nothing; leave it out',
      '/translations/0/sections must be a list',
    ])
    const twice = {
      language: 'de',
      fields: [
        {
          field: 'paid',
          options: [
            { value: 'true', label: 'Ja' },
            { value: 'true', label: 'Doch' },
          ],
        },
        { field: 'paid', label: 'Bezahlt' },
      ],
      sections: [0, 0].map((occurrence) => ({ anchor: { label: 'Order', occurrence }, label: 'Auftrag' })),
      actions: [
        {
          action: 'close',
          inputs: [
            { input: 'reason', label: 'Grund' },
            { input: 'reason', label: 'Anlass' },
          ],
        },
      ],
    }
    expect(shape([twice])).toEqual([
      '/translations/0/fields/0/options/1: true appears twice',
      '/translations/0/fields/1: paid appears twice',
      '/translations/0/sections/1: "Order" appears twice',
      '/translations/0/actions/0/inputs/1: reason appears twice',
    ])
  })

  // Words and nothing else: a translation that could carry a type, a filter
  // or another anchor would be a second way to change what a form does,
  // one nobody reviews as that. Watched failing with unknown properties
  // passed over.
  test('holds words alone, each one a person can read', () => {
    expect(shape([{ language: 'de', specVersion: '5', title: 'Auftrag' }])).toEqual(['/translations/0/specVersion is not a word a translation has there'])
    expect(
      shape([
        {
          language: 'de',
          title: '',
          group: ' Verkauf',
          fields: [{ field: 'notes', label: { $t: 'notes' }, type: 'number' }, { field: '' }, 'notes'],
          views: [{ view: 'Open', name: 'Off\nen', filter: [] }],
          actions: [{ action: 'close', confirm: 'Schliessen?\nWirklich?', label: 'Schlie\uD800en' }],
        },
      ]),
    ).toEqual([
      '/translations/0/title needs words a person can read',
      '/translations/0/group cannot start or end with a space',
      '/translations/0/fields/0/label must be text',
      '/translations/0/fields/0/type is not a word a translation has there',
      '/translations/0/fields/1/field must be a field key',
      '/translations/0/fields/1: says nothing; leave it out',
      '/translations/0/fields/2 must be an object',
      '/translations/0/views/0/name cannot contain a control character',
      '/translations/0/views/0/filter is not a word a translation has there',
      '/translations/0/actions/0/label cannot contain an unpaired UTF-16 surrogate',
    ])
    expect(shape([{ language: 'de', constructor: 'x', title: 'Auftrag' }])).toEqual(['/translations/0/constructor is not a word a translation has there'])
  })

  // A form in another language is a form document, and one formancy refuses
  // is one no renderer draws: a German label a character too long would
  // have opened a blank page for German readers alone. So the bounds here
  // are formancy's own, asked of its validator rather than repeated:
  // watched failing with either limit one higher.
  test('is held to the lengths formancy’s own documents are', () => {
    const longest = (extra: number): FormTranslation => ({
      language: 'de',
      title: 'T'.repeat(TITLE_LIMIT + extra),
      fields: [{ field: 'notes', label: 'L'.repeat(WORDS_LIMIT + extra), description: 'D'.repeat(WORDS_LIMIT + extra) }],
      sections: [{ anchor: { label: 'Order', occurrence: 0 }, label: 'S'.repeat(WORDS_LIMIT + extra) }],
      actions: [{ action: 'close', label: 'A'.repeat(TITLE_LIMIT + extra), confirm: 'C'.repeat(WORDS_LIMIT + extra) }],
    })
    expect(shape([longest(0)])).toEqual([])
    expect(shape([longest(1)])).toEqual([
      `/translations/0/title is at most ${String(TITLE_LIMIT)} characters`,
      `/translations/0/fields/0/label is at most ${String(WORDS_LIMIT)} characters`,
      `/translations/0/fields/0/description is at most ${String(WORDS_LIMIT)} characters`,
      `/translations/0/sections/0/label is at most ${String(WORDS_LIMIT)} characters`,
      `/translations/0/actions/0/label is at most ${String(TITLE_LIMIT)} characters`,
      `/translations/0/actions/0/confirm is at most ${String(WORDS_LIMIT)} characters`,
    ])
    const { form, base, bindings } = published()
    const said = (extra: number) =>
      inLanguage(
        {
          form,
          base,
          bindings: { ...bindings, root: GENERATED.bindings.root },
          presentation: { ...PRESENTATION, translations: [longest(extra)] },
          snapshot: { kind: 'postgres' },
        },
        'de',
      ).form
    expect(validateSchema(said(0)).valid).toBe(true)
    expect(validateSchema({ ...form, title: said(1).title }).valid).toBe(false)
    expect(validateSchema({ ...form, model: said(1).model }).valid).toBe(false)
    expect(validateSchema({ ...form, layouts: said(1).layouts }).valid).toBe(false)
  })
})

describe('the fit of a form’s words in another language', () => {
  test('is every word for something the form has', () => {
    expect(fit(GERMAN)).toEqual([])
    expect(fitTranslations([GERMAN], published()).kept).toEqual([GERMAN])
  })

  // A word for nothing the form has is shown nowhere, and the administrator
  // who wrote it would look for it on the page. Watched failing with a word
  // for nothing let through.
  test('refuses a word for a field, an option, a section, a state, a view or an action it has not', () => {
    expect(
      fit({
        fields: [
          { field: 'notes', label: 'Bemerkungen', options: [{ value: 'x', label: 'X' }] },
          { field: 'paid', options: [{ value: 'maybe', label: 'Vielleicht' }] },
          { field: 'colour', label: 'Farbe' },
        ],
        sections: [{ anchor: { label: 'Order', occurrence: 1 }, label: 'Auftrag' }],
        states: [{ state: 'lost', label: 'Verloren' }],
        views: [{ view: 'Offen', name: 'Offen' }],
        actions: [
          { action: 'close', inputs: [{ input: 'amount', label: 'Betrag' }] },
          { action: 'archive', label: 'Archivieren' },
        ],
      }),
    ).toEqual([
      '/translations/0/sections/0: the form has no section "Order" (occurrence 1)',
      "/translations/0/states/0: lost is no state the policy's moves name",
      '/translations/0/views/0: the form has no view “Offen”',
      '/translations/0/fields/0/options/0: notes offers no option x',
      '/translations/0/fields/1/options/0: paid offers no option maybe',
      '/translations/0/fields/2: the form has no field colour',
      "/translations/0/actions/0/inputs/0: close's dialog has no field amount",
      '/translations/0/actions/1: the form binds no action archive',
    ])
  })

  // A German reader asked before an action an English one is not would be a
  // form that behaves by its language; and a group named in one language
  // alone would list the form where nobody else finds it. Watched failing
  // with each let through.
  test('refuses help text, a question, an answer or a group where the form has none', () => {
    const silent: PresentationOverrides = { ...PRESENTATION, fields: [], actions: [] }
    delete silent.actions
    expect(
      fit(
        {
          group: 'Verkauf',
          fields: [{ field: 'notes', description: 'Sieht der Kunde.' }],
          actions: [{ action: 'close', confirm: 'Schliessen?', done: 'Zu.', inputs: [{ input: 'reason', description: 'Bleibt.' }] }],
        },
        { ...published(silent), grouped: false },
      ),
    ).toEqual([
      '/translations/0/group: the form is listed in no group; leave it out',
      '/translations/0/fields/0/description: notes has no help text to translate; leave it out',
      '/translations/0/actions/0/inputs/0/description: reason has no help text to translate; leave it out',
      '/translations/0/actions/0/confirm: close asks nothing before it runs; leave it out',
      '/translations/0/actions/0/done: close says nothing of its own once it ran; leave it out',
    ])
  })

  // A picker shows views by their names, so two of one name are one choice
  // that lists two ways, whether both are translated, or one takes the
  // published name of another, or a region's takes the language's. Watched
  // failing with the names of one entry alone compared: only the first was
  // refused.
  test('never names two views alike in one language', () => {
    const views = (language: string, ...names: Array<[view: string, name: string]>): FormTranslation => ({
      language,
      views: names.map(([view, name]) => ({ view, name })),
    })
    const problems = (...translations: FormTranslation[]) => misfits(translations)
    expect(problems(views('de', ['Open', 'Offen'], ['By amount', 'offen']))).toEqual([
      '/translations/0/views: “Offen” names more than one view in de',
      '/translations/0/views: “offen” names more than one view in de',
    ])
    expect(problems(views('de', ['Open', 'By amount']))).toEqual(['/translations/0/views: “By amount” names more than one view in de'])
    expect(problems(views('de', ['By amount', 'Offen']), views('de-CH', ['Open', 'Offen']))).toEqual([
      '/translations/1/views: “Offen” names more than one view in de-CH',
    ])
    // Each the other's published name is two names still.
    expect(problems(views('de', ['Open', 'By amount'], ['By amount', 'Open']))).toEqual([])
  })

  // One spelling: the same words in another order would be another file.
  test('is in the form’s order', () => {
    const [ship, close] = GERMAN.actions as NonNullable<FormTranslation['actions']>
    if (ship === undefined || close === undefined) throw new Error('two actions')
    const turned: FormTranslation = { ...GERMAN, fields: [...(GERMAN.fields ?? [])].reverse(), actions: [close, ship] }
    expect(fit(turned)).toEqual(['/translations/0/fields: not in the form’s order', '/translations/0/actions: not in the form’s order'])
    expect(fitTranslations([turned], published()).kept).toEqual([GERMAN])
  })

  // What the studio publishes of a draft whose field, view or help text a
  // person took away since: the words that still are for something, and no
  // entry left empty. A view that goes back to its published name may meet
  // another's there, so names are taken out until none is shared.
  test('keeps what still is for something, and nothing left empty', () => {
    const { kept } = fitTranslations(
      [
        {
          language: 'de',
          fields: [
            { field: 'colour', label: 'Farbe' },
            { field: 'notes', description: 'Sieht der Kunde.' },
          ],
          views: [{ view: 'Open', name: 'Offen' }],
        },
        { language: 'fr', views: [{ view: 'Closed', name: 'Fermées' }] },
        {
          language: 'it',
          title: 'Ordine',
          views: [
            { view: 'Open', name: 'Aperti' },
            { view: 'By amount', name: 'Aperti' },
          ],
        },
      ],
      published({ ...PRESENTATION, fields: [] }),
    )
    expect(kept).toEqual([
      { language: 'de', views: [{ view: 'Open', name: 'Offen' }] },
      { language: 'it', title: 'Ordine' },
    ])
  })

  // A bundle's own policy says its states, and its root's schema whether it
  // is in a group nobody typed: what a publish asks, and what the studio
  // leaves out of a draft whose word is for nothing any more, are one
  // answer. Watched failing with the states taken for none and the group
  // read from the presentation alone.
  test('is asked of a bundle with its own states and the group it is listed in', () => {
    const { form, base } = published()
    const bundle = { form, base, bindings: GENERATED.bindings, presentation: { ...PRESENTATION, translations: [GERMAN] }, policy: MOVES, snapshot: PG }
    expect(translationProblems(bundle)).toEqual([])
    expect(fittingTranslations(bundle)).toEqual([GERMAN])
    const ungrouped = { ...bundle, presentation: { ...bundle.presentation, group: null } }
    expect(translationProblems(ungrouped)).toEqual(['/translations/0/group: the form is listed in no group; leave it out'])
    expect(fittingTranslations(ungrouped)[0]).not.toHaveProperty('group')
    expect(translationProblems({ ...bundle, policy: ACTION_POLICY })).toEqual([
      "/translations/0/states/0: placed is no state the policy's moves name",
      "/translations/0/states/1: shipped is no state the policy's moves name",
    ])
    expect(translationProblems({ ...bundle, presentation: PRESENTATION })).toEqual([])
  })
})
