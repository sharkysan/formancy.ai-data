import { validateSchema } from '@formancy/spec/validate'
import { describe, expect, test } from 'vitest'
import { actionForm, ACTION_POLICY } from '../actions/test-actions.js'
import { stateMoves } from '../policy/evaluate.js'
import type { FormPolicy } from '../policy/types.js'
import { exportColumns } from '../records/export.js'
import { listColumns } from '../records/list.js'
import { formMenu, menuForm } from '../records/menu.js'
import { CLERK, PG } from '../records/test-support.js'
import { presentedActions } from './actions.js'
import { applyPresentation } from './apply.js'
import type { Worded } from './in-language.js'
import { inLanguage } from './in-language.js'
import type { FormTranslation } from './translations.js'
import type { PresentationOverrides } from './types.js'
import { EMPTY_PRESENTATION } from './types.js'
import { viewsFor } from './views.js'

/*
 * A published bundle as somebody reads it in another language (0242): every
 * word of it in the nearest language that has one, and everything a word is
 * for as it was.
 */

const GENERATED = actionForm()
const PUBLISHED: PresentationOverrides = {
  ...EMPTY_PRESENTATION,
  fields: [{ field: 'notes', anchor: { kind: 'column', column: 'notes' }, label: 'Remarks', description: 'Shown to the customer.' }],
  sections: [{ anchor: { label: 'Order', occurrence: 0 }, label: 'The order' }],
  states: [{ state: 'shipped', label: 'On its way' }],
  views: [
    { name: 'Open', filter: [{ field: 'status', op: 'equals', value: 'placed' }], sort: [], default: true },
    { name: 'By amount', filter: [], sort: [{ field: 'amount', direction: 'desc' }] },
  ],
  actions: [{ action: 'close', confirm: 'Close this order?', refresh: ['list'], inputs: [{ input: 'reason', description: 'Kept with the order.' }] }],
}
const GERMAN: FormTranslation = {
  language: 'de',
  title: 'Auftrag',
  group: 'Verkauf',
  fields: [
    { field: 'notes', label: 'Bemerkungen', description: 'Sieht der Kunde.' },
    { field: 'paid', options: [{ value: 'true', label: 'Ja' }] },
  ],
  sections: [{ anchor: { label: 'Order', occurrence: 0 }, label: 'Der Auftrag' }],
  states: [{ state: 'placed', label: 'Aufgegeben' }],
  views: [{ view: 'Open', name: 'Offen' }],
  actions: [
    { action: 'ship', label: 'Versenden' },
    { action: 'close', confirm: 'Diesen Auftrag schliessen?', inputs: [{ input: 'reason', label: 'Grund', description: 'Bleibt beim Auftrag.' }] },
  ],
}
const SWISS: FormTranslation = {
  language: 'de-CH',
  title: 'Bestellung',
  fields: [{ field: 'notes', label: 'Notizen' }],
  states: [{ state: 'placed', label: 'Bestellt' }],
}

function bundle(translations?: FormTranslation[], presentation: PresentationOverrides = PUBLISHED): Worded {
  const chosen = translations === undefined ? presentation : { ...presentation, translations }
  const applied = applyPresentation(GENERATED.form, chosen, GENERATED.bindings)
  if (!applied.ok) throw new Error(applied.problems.join('; '))
  return { form: applied.form, base: GENERATED.form, presentation: chosen, bindings: GENERATED.bindings, snapshot: PG }
}

const fieldOf = (of: Worded, key: string) => of.form.model.fields.find((field) => field.key === key)
const sectionsOf = (of: Worded) => (of.form.layouts?.[0]?.nodes ?? []).map((node) => (node as { label?: unknown }).label)

describe('a form in another language', () => {
  test('has every word of it that language has, and the published one for each it has not', () => {
    const german = inLanguage(bundle([GERMAN]), 'de')
    expect(german.form.title).toBe('Auftrag')
    expect(fieldOf(german, 'notes')).toEqual({ ...fieldOf(bundle(), 'notes'), label: 'Bemerkungen', description: 'Sieht der Kunde.' })
    expect(fieldOf(german, 'paid')?.options).toEqual([
      { value: 'true', label: 'Ja' },
      { value: 'false', label: 'No' },
    ])
    expect(fieldOf(german, 'amount')).toEqual(fieldOf(bundle(), 'amount'))
    expect(sectionsOf(german)).toEqual(['Der Auftrag', 'Record'])
    expect(german.presentation.group).toBe('Verkauf')
    expect(german.presentation.states).toEqual([
      { state: 'shipped', label: 'On its way' },
      { state: 'placed', label: 'Aufgegeben' },
    ])
    expect(german.presentation.views?.map((view) => view.name)).toEqual(['Offen', 'By amount'])
    expect(validateSchema(german.form).valid).toBe(true)
  })

  // The person's region, then their language, then as published, for each
  // word on its own: a Swiss entry of two words must not send every other
  // back to English. Watched failing with the nearest entry alone read, and
  // with the language's word for a state kept over the region's.
  test('takes each word from the nearest language that has it', () => {
    const swiss = inLanguage(bundle([GERMAN, SWISS]), 'de-CH')
    expect([swiss.form.title, fieldOf(swiss, 'notes')?.label, fieldOf(swiss, 'notes')?.description]).toEqual(['Bestellung', 'Notizen', 'Sieht der Kunde.'])
    expect(swiss.presentation.states).toContainEqual({ state: 'placed', label: 'Bestellt' })
    expect(swiss.presentation.views?.[0]?.name).toBe('Offen')
    expect(inLanguage(bundle([GERMAN, SWISS]), 'de-AT').form.title).toBe('Auftrag')
  })

  // Somebody who asks for none, or for one the form has no word in, reads
  // what every reader read before there were languages.
  test('is the bundle itself where nothing answers', () => {
    const given = bundle([GERMAN])
    expect(inLanguage(given, undefined)).toBe(given)
    expect(inLanguage(given, 'fr')).toBe(given)
    const silent = bundle()
    expect(inLanguage(silent, 'de')).toBe(silent)
  })

  // The route reads the store's bundle for others too: one written into
  // would answer the next reader in this one's language.
  test('leaves the published bundle as it was', () => {
    const given = bundle([GERMAN, SWISS])
    const before: unknown = JSON.parse(JSON.stringify(given))
    inLanguage(given, 'de-CH')
    expect(given).toEqual(before)
  })

  // A form that behaves by the language it is read in would be two forms
  // under one review: every key, value, type, order and condition is the
  // published one.
  test('differs from the published one in its words alone', () => {
    const [published, german] = [bundle([GERMAN]), inLanguage(bundle([GERMAN]), 'de')]
    expect(german.bindings).toBe(published.bindings)
    expect(german.snapshot).toBe(published.snapshot)
    expect(german.base).toBe(published.base)
    const wordless = (value: unknown): unknown =>
      Array.isArray(value)
        ? value.map(wordless)
        : typeof value === 'object' && value !== null
          ? Object.fromEntries(
              Object.entries(value)
                .filter(([key]) => !['label', 'title', 'description'].includes(key))
                .map(([key, held]) => [key, wordless(held)]),
            )
          : value
    expect(wordless(german.form)).toEqual(wordless(published.form))
    expect(german.presentation.views?.map(({ filter, sort, default: opens }) => ({ filter, sort, opens }))).toEqual(
      published.presentation.views?.map(({ filter, sort, default: opens }) => ({ filter, sort, opens })),
    )
  })

  // A view in another language is the same view: whoever kept one by its
  // name -- a page the view a person last chose -- finds it again after a
  // change of language by the name it is published under, which a view
  // named as published does not carry. Watched failing with the published
  // name left out.
  test('keeps the name each view is published under beside the one it is read by', () => {
    const german = inLanguage(bundle([{ ...GERMAN, views: [...(GERMAN.views ?? []), { view: 'By amount', name: 'By amount' }] }]), 'de')
    const offered = viewsFor(german.presentation.views ?? [], CLERK, '2026-12-28')
    expect(offered.map(({ name, published }) => ({ name, published }))).toEqual([
      { name: 'Offen', published: 'Open' },
      { name: 'By amount', published: undefined },
    ])
  })

  // An action's dialog is titled and its section labelled by the action's
  // label, and what a run asks, says and reads again is the form's: a
  // sentence the form does not say is not said in German either. Watched
  // failing with the question of a silent action served.
  test('words its actions, their dialogs, and only the sentences the form says', () => {
    const [ship, close] = presentedActions(GENERATED.bindings, inLanguage(bundle([GERMAN]), 'de').presentation.actions)
    expect(ship).toMatchObject({ name: 'ship', label: 'Versenden', confirm: null, done: null, refresh: [] })
    expect(close).toMatchObject({ name: 'close', label: 'Close', confirm: 'Diesen Auftrag schliessen?', done: null, refresh: ['list'] })
    expect(close?.dialog?.model.fields[0]).toMatchObject({ key: 'reason', label: 'Grund', description: 'Bleibt beim Auftrag.' })
    const silent = { ...PUBLISHED }
    delete silent.actions
    const [, asked] = presentedActions(GENERATED.bindings, inLanguage(bundle([GERMAN], silent), 'de').presentation.actions)
    expect(asked).toMatchObject({ confirm: null })
    expect(asked?.dialog?.model.fields[0]).toMatchObject({ label: 'Grund' })
    expect(asked?.dialog?.model.fields[0]).not.toHaveProperty('description')
  })

  // A file edited by hand is read by its shape alone, so a word for
  // something the form has not may be in it: passed over, never a form
  // that cannot be opened in one language. A group for a form that is in
  // none stays none, or the menu would list it apart for German readers.
  test('passes over a word for something the form does not have', () => {
    const odd: FormTranslation = {
      language: 'de',
      group: 'Verkauf',
      fields: [
        { field: 'colour', label: 'Farbe' },
        { field: 'amount', description: 'In Franken.', options: [{ value: 'x', label: 'X' }] },
      ],
      sections: [{ anchor: { label: 'Order', occurrence: 7 }, label: 'Auftrag' }],
      views: [{ view: 'Closed', name: 'Zu' }],
      actions: [{ action: 'archive', label: 'Archivieren' }],
    }
    const given = bundle([odd], { ...PUBLISHED, group: null })
    const german = inLanguage(given, 'de')
    expect(german.form).toEqual(given.form)
    expect(german.presentation.group).toBeNull()
    expect(german.presentation.views).toEqual(given.presentation.views)
    expect(german.presentation.actions?.map((action) => action.action)).toEqual(['close'])
  })
})

describe('what is made of a form in another language', () => {
  const MOVES: FormPolicy = {
    ...ACTION_POLICY,
    transitions: { field: 'status', moves: [{ from: 'placed', to: 'shipped', roles: ['clerk'] }] },
  }

  // The routes read a bundle in one language and go on as before, so the
  // menu, the list, the moves and a file's header follow with nothing of
  // their own to forget (0242).
  test('is in it too: the menu, the views, the moves and a file’s header', () => {
    const german = inLanguage(bundle([GERMAN]), 'de')
    const { group } = german.presentation
    const menu = menuForm(
      {
        id: 'order',
        title: german.form.title,
        ...(group === undefined ? {} : { group }),
        connection: 'erp',
        snapshot: PG,
        bindings: GENERATED.bindings,
        policy: ACTION_POLICY,
      },
      CLERK,
    )
    expect(formMenu([menu]).forms.map(({ id, title, group: listed }) => ({ id, title, group: listed }))).toEqual([
      { id: 'order', title: 'Auftrag', group: 'Verkauf' },
    ])
    const all = GENERATED.bindings.fields.map((field) => field.field)
    const views = viewsFor(german.presentation.views ?? [], CLERK, '2026-12-28')
    expect(listColumns(GENERATED.bindings, all, views).views[0]).toMatchObject({ name: 'Offen', published: 'Open', default: true })
    expect(stateMoves(MOVES, CLERK, GENERATED.bindings, german.presentation.states)?.labels).toEqual([
      { state: 'shipped', label: 'On its way' },
      { state: 'placed', label: 'Aufgegeben' },
    ])
    expect(exportColumns(german.form, GENERATED.bindings, ['notes', 'amount']).headers).toEqual(['Amount', 'Bemerkungen'])
  })
})
