import type { FormSchema } from '@formancy/spec'
import type { FormBindings } from '../generate/types.js'
import type { MetadataSnapshot } from '../metadata.js'
import type { FormPolicy } from '../policy/types.js'
import { presentedActions } from './actions.js'
import { formGroup, groupProblem } from './group.js'
import { languageProblem, nearest } from './language.js'
import { describeSection, isRecord, isSectionAnchor, readGeneratedLayout, SECTION_ANCHOR } from './layout.js'
import { statesOf } from './state-labels.js'
import type { PresentationOverrides, SectionAnchor, StateLabel } from './types.js'
import { nameProblem } from './views.js'

/*
 * A form's words in further languages (0242): for each language what an
 * administrator calls the form, its fields and their options, its sections,
 * its states, its views and its actions there. Each names what it is a word
 * for by what never changes with a language -- a field's key, an option's
 * value, a state as its column holds it, a view and an action by the name
 * they are published under -- and says nothing else of it, so no language
 * can add a field, a condition or a question the form does not have.
 *
 * Two questions, asked at two times, as a list view's are. Its shape, on
 * every read of a version as at every write (`translationShapeProblems`).
 * Its fit, at every write but a restore (`translationProblems`): a word for
 * something the form has not is shown nowhere, and is refused rather than
 * kept. Which word a person reads is `in-language.ts`'s, and the carry to a
 * regenerated form `rebase-translations.ts`'s.
 *
 * Pure and isomorphic, as the presentation is.
 */

/** A field's words in one language. */
export interface FieldTranslation {
  field: string
  label?: string
  /** Its help text, where the form has one for it. */
  description?: string
  /** The labels of a select's options, each by the value it stores. */
  options?: Array<{ value: string; label: string }>
}

/** An action's words in one language, by its name; `confirm` and `done` where the form says such a sentence. */
export interface ActionTranslation {
  action: string
  label?: string
  confirm?: string
  done?: string
  /** The words of its dialog's fields, each by its key. */
  inputs?: Array<{ input: string; label?: string; description?: string }>
}

/** A form's words in one language: each where the administrator gave one, and as published where not. */
export interface FormTranslation {
  /** A language, or a language and a region: `de`, `de-CH` (`language.ts`). */
  language: string
  title?: string
  /** The group the form is listed under, where it is in one. */
  group?: string
  fields?: FieldTranslation[]
  /** Each section by the label the generator wrote, as the presentation names it. */
  sections?: Array<{ anchor: SectionAnchor; label: string }>
  /** Each state as its column holds it, whether or not it has a label as published. */
  states?: StateLabel[]
  /** Each view by the name it is published under. */
  views?: Array<{ view: string; name: string }>
  actions?: ActionTranslation[]
}

/** The longest text a form document holds, in UTF-16 code units: formancy's own bound on a label and on help text, so that a form in another language is one every renderer draws. */
export const WORDS_LIMIT = 300
/** The longest title of a document, a form's and an action's dialog's: formancy's own. */
export const TITLE_LIMIT = 200

/** A word's reason not to be one, or `null`. */
type Reads = (value: unknown) => string | null

/** Words a person can read, as a view's name is, at most `limit` long. */
const words =
  (limit: number): Reads =>
  (value) =>
    nameProblem(value) ?? ((value as string).length > limit ? `is at most ${String(limit)} characters` : null)

const label = words(WORDS_LIMIT)
const title = words(TITLE_LIMIT)
/** A sentence, or several: words that may run over lines. */
const sentence: Reads = (value) => label(typeof value === 'string' ? value.replaceAll('\n', ' ') : value)
const group: Reads = (value) => (typeof value === 'string' ? groupProblem(value) : 'must be text')

/** One list of a translation: what each entry is keyed by, and what an entry may say -- a word, or a list of its own. */
interface ListShape {
  key: string
  /** The key as text that tells two entries apart, or `null` where it is none. */
  keyOf: (value: unknown) => string | null
  /** What a key that is none must be. */
  mustBe: string
  says: Readonly<Record<string, Reads | ListShape>>
}

const named = (key: string, mustBe: string, says: ListShape['says']): ListShape => ({
  key,
  keyOf: (value) => (typeof value === 'string' && value !== '' ? value : null),
  mustBe,
  says,
})

const LISTS: Readonly<Record<string, ListShape>> = {
  fields: named('field', 'must be a field key', {
    label,
    description: sentence,
    options: named('value', 'must be an option’s value', { label }),
  }),
  sections: {
    key: 'anchor',
    keyOf: (value) => (isSectionAnchor(value) ? describeSection(value) : null),
    mustBe: SECTION_ANCHOR,
    says: { label },
  },
  states: named('state', 'must be a state, as its column holds it', { label }),
  views: named('view', 'must be a view’s name, as it is published', { name: label }),
  actions: named('action', 'must be an action’s name', {
    label: title,
    confirm: sentence,
    done: sentence,
    inputs: named('input', 'must be a dialog field’s key', { label, description: sentence }),
  }),
}

/** What an entry says beside its key, at `at`: known properties, each as it must be, and one at least. */
function saysProblems(entry: Record<string, unknown>, key: string, says: ListShape['says'], at: string): string[] {
  const problems: string[] = []
  const said = Object.keys(entry).filter((property) => property !== key)
  for (const property of said) {
    const shape = Object.hasOwn(says, property) ? says[property] : undefined
    if (shape === undefined) problems.push(`${at}/${property} is not a word a translation has there`)
    else if (typeof shape !== 'function') problems.push(...listProblems(entry[property], shape, `${at}/${property}`))
    else {
      const problem = shape(entry[property])
      if (problem !== null) problems.push(`${at}/${property} ${problem}`)
    }
  }
  if (said.length === 0) problems.push(`${at}: says nothing; leave it out`)
  return problems
}

/** Every reason `value` is not a list of `shape`: not a list, none, an entry that is none, or two for one thing. */
function listProblems(value: unknown, shape: ListShape, at: string): string[] {
  if (!Array.isArray(value)) return [`${at} must be a list`]
  if (value.length === 0) return [`${at}: names none; leave it out`]
  const seen = new Set<string>()
  return (value as unknown[]).flatMap((entry, index) => {
    const where = `${at}/${String(index)}`
    if (!isRecord(entry)) return [`${where} must be an object`]
    const key = shape.keyOf(entry[shape.key])
    const twice = key !== null && seen.has(key)
    if (key !== null) seen.add(key)
    return [
      ...(key === null ? [`${where}/${shape.key} ${shape.mustBe}`] : twice ? [`${where}: ${key} appears twice`] : []),
      ...saysProblems(entry, shape.key, shape.says, where),
    ]
  })
}

/**
 * Every reason `value` is not a presentation's `translations` by shape: a
 * list, not empty -- none is the property left out, so a presentation has
 * one spelling -- with one entry for each language, and in it known words
 * alone: each one a person can read and formancy holds, no list empty,
 * nothing named twice, and no entry that says nothing.
 */
export function translationShapeProblems(value: unknown): string[] {
  const language: ListShape = {
    key: 'language',
    keyOf: (tag) => (languageProblem(tag) === null ? (tag as string) : null),
    mustBe: languageProblem(undefined) as string,
    says: { title, group, ...LISTS },
  }
  if (Array.isArray(value) && value.length === 0) return ['translations: none; leave it out']
  return listProblems(value, language, '/translations')
}

/** What a form has words for: what `fitTranslations` holds a translation to. */
export interface TranslatedForm {
  /** The form as published, its presentation applied. */
  form: FormSchema
  /** The base it was presented over, whose sections the anchors name. */
  base: FormSchema
  bindings: Pick<FormBindings, 'actions'>
  presentation: Pick<PresentationOverrides, 'views' | 'actions'>
  /** The states the policy's moves name (`statesOf`), or `null` where they are not known and none is asked about: a regeneration changes no state. */
  states: readonly string[] | null
  /** Whether the form is listed in a group (`formGroup`): there is none to name otherwise. */
  grouped: boolean
}

/** A word that is for nothing the form has, or a list in another order than the form's. */
interface Misfit {
  language: string
  /** What the word was for, as a message names it; `null` where nothing is dropped, for an order. */
  what: string | null
  problem: string
}

/** What is said of a misfit where it is found: its place, why, and what it was for. */
type Said = (at: string, why: string, what: string | null) => void

/**
 * The entries of `given` for something of `known`, in its order, each as
 * `trimmed` leaves it and none that then says nothing; every other is said,
 * and so is another order, since it is a second spelling of the same.
 */
function fitted<T extends object>(
  given: readonly T[] | undefined,
  known: readonly string[],
  keyOf: (entry: T) => string,
  at: string,
  missing: (key: string) => { why: string; what: string },
  said: Said,
  trimmed: (entry: T, at: string) => T = (entry) => entry,
): T[] {
  const places = new Map(known.map((key, index) => [key, index]))
  const found: Array<{ entry: T; place: number }> = []
  for (const [index, entry] of (given ?? []).entries()) {
    const where = `${at}/${String(index)}`
    const place = places.get(keyOf(entry))
    if (place === undefined) {
      const { why, what } = missing(keyOf(entry))
      said(where, why, what)
      continue
    }
    const kept = trimmed(entry, where)
    if (Object.keys(kept).length > 1) found.push({ entry: kept, place })
  }
  const ordered = [...found].sort((left, right) => left.place - right.place)
  if (ordered.some((each, index) => each !== found[index])) said(at, 'not in the form’s order', null)
  return ordered.map((each) => each.entry)
}

/** A word that translates one the form may not have: its property, whether the form has it, and what is said where not. */
interface Translates {
  word: string
  has: boolean
  why: string
  what: string
}

/** `entry` without the words that translate none of the form's, each said. */
function without<T extends object>(entry: T, at: string, translates: readonly Translates[], said: Said): T {
  const lacking = translates.filter(({ word, has }) => !has && Object.hasOwn(entry, word))
  for (const { word, why, what } of lacking) said(`${at}/${word}`, `${why}; leave it out`, what)
  return Object.fromEntries(Object.entries(entry).filter(([key]) => !lacking.some(({ word }) => word === key))) as T
}

/** A list as the property of a translation it is, or nothing where it is empty. */
const listed = <K extends string, T>(key: K, entries: T[]): { [Key in K]?: T[] } => (entries.length === 0 ? {} : ({ [key]: entries } as { [Key in K]: T[] }))

/** The words of a language's fields that are for the form's. */
function fitFields(given: FormTranslation['fields'], at: string, { form }: TranslatedForm, said: Said): FieldTranslation[] {
  const model = new Map(form.model.fields.map((field) => [field.key, field]))
  const missing = (key: string) => ({ why: `the form has no field ${key}`, what: `field ${key}` })
  return fitted(
    given,
    [...model.keys()],
    (words) => words.field,
    at,
    missing,
    said,
    ({ options, ...words }, where) => {
      const { field: key } = words
      const field = model.get(key)
      const help = { word: 'description', has: field?.description !== undefined, why: `${key} has no help text to translate`, what: `the help text of ${key}` }
      const offered = fitted(
        options,
        (field?.options ?? []).map((option) => option.value),
        (option) => option.value,
        `${where}/options`,
        (value) => ({ why: `${key} offers no option ${value}`, what: `option ${value} of ${key}` }),
        said,
      )
      return { ...without(words, where, [help], said), ...listed('options', offered) }
    },
  )
}

/** The words of a language's actions that are for the form's, and of what the form says of them. */
function fitActions(given: FormTranslation['actions'], at: string, form: TranslatedForm, said: Said): ActionTranslation[] {
  const actions = new Map(presentedActions(form.bindings, form.presentation.actions).map((action) => [action.name, action]))
  const missing = (name: string) => ({ why: `the form binds no action ${name}`, what: `action ${name}` })
  return fitted(
    given,
    [...actions.keys()],
    (words) => words.action,
    at,
    missing,
    said,
    ({ inputs, ...words }, where) => {
      const { action: name } = words
      const action = actions.get(name)
      const asked = new Map((action?.dialog?.model.fields ?? []).map((field) => [field.key, field]))
      const sentences = [
        { word: 'confirm', has: action?.confirm !== null, why: `${name} asks nothing before it runs`, what: `the question of ${name}` },
        { word: 'done', has: action?.done !== null, why: `${name} says nothing of its own once it ran`, what: `the answer of ${name}` },
      ]
      const answered = fitted(
        inputs,
        [...asked.keys()],
        (input) => input.input,
        `${where}/inputs`,
        (input) => ({ why: `${name}'s dialog has no field ${input}`, what: `${input} in the dialog of ${name}` }),
        said,
        (input, place) => {
          const { input: key } = input
          const why = `${key} has no help text to translate`
          const help = { word: 'description', has: asked.get(key)?.description !== undefined, why, what: `the help text of ${key} in the dialog of ${name}` }
          return without(input, place, [help], said)
        },
      )
      return { ...without(words, where, sentences, said), ...listed('inputs', answered) }
    },
  )
}

/** The words of one language that are for what the form has. */
function fitOne(entry: FormTranslation, at: string, form: TranslatedForm, said: Said): FormTranslation {
  const layout = readGeneratedLayout(form.base)
  const sections = fitted(
    entry.sections,
    layout.ok ? layout.sections.map((section) => describeSection(section.anchor)) : [],
    (section) => describeSection(section.anchor),
    `${at}/sections`,
    (section) => ({ why: `the form has no section ${section}`, what: `section ${section}` }),
    said,
  )
  const states = fitted(
    entry.states,
    form.states ?? (entry.states ?? []).map((state) => state.state),
    (state) => state.state,
    `${at}/states`,
    (state) => ({ why: `${state} is no state the policy's moves name`, what: `state ${state}` }),
    said,
  )
  const views = fitted(
    entry.views,
    (form.presentation.views ?? []).map((view) => view.name),
    (view) => view.view,
    `${at}/views`,
    (view) => ({ why: `the form has no view “${view}”`, what: `view “${view}”` }),
    said,
  )
  if (entry.group !== undefined && !form.grouped) said(`${at}/group`, 'the form is listed in no group; leave it out', 'the group')
  return {
    language: entry.language,
    ...(entry.title === undefined ? {} : { title: entry.title }),
    ...(entry.group === undefined || !form.grouped ? {} : { group: entry.group }),
    ...listed('fields', fitFields(entry.fields, `${at}/fields`, form, said)),
    ...listed('sections', sections),
    ...listed('states', states),
    ...listed('views', views),
    ...listed('actions', fitActions(entry.actions, `${at}/actions`, form, said)),
  }
}

/** What somebody who asks in `language` reads for the view published as `view`: the nearest translation's name for it, or its own. */
export function viewNameIn(translations: readonly FormTranslation[], language: string, view: string): string {
  const own = nearest(translations, language).flatMap((entry) => entry.views?.find((candidate) => candidate.view === view)?.name ?? [])
  return own[0] ?? view
}

/** The views `entry` names as another view of the form is named for a reader of its language, each with that name: a picker shows views by their names alone. */
function shared(translations: readonly FormTranslation[], entry: FormTranslation, views: readonly string[]): string[] {
  const names = new Map(views.map((view) => [view, viewNameIn(translations, entry.language, view).toLowerCase()]))
  return (entry.views ?? []).map((own) => own.view).filter((view) => [...names].some(([other, name]) => other !== view && name === names.get(view)))
}

/**
 * `translations` as far as they are for what the form has, in the form's
 * order, and every reason one is not (0242): what a write refuses, what the
 * studio leaves out of a draft whose field or view a person took away, and
 * what a regeneration drops -- one function, so the three cannot disagree.
 *
 * A word is for a field, a select's option, a section of the base, a state
 * the policy's moves name, and a view and an action the form has. Help text,
 * the question an action asks and what it says once it ran are translated
 * where the form has them, and a group where the form is in one: a person
 * reading another language is asked and told no more than the others. And
 * two views of one language never have one name, whichever of the two the
 * language names -- which a picker could not tell apart.
 */
export function fitTranslations(translations: readonly FormTranslation[], form: TranslatedForm): { kept: FormTranslation[]; misfits: Misfit[] } {
  const misfits: Misfit[] = []
  const views = (form.presentation.views ?? []).map((view) => view.name)
  let kept = translations.map((entry, index) =>
    fitOne(entry, `/translations/${String(index)}`, form, (at, why, what) => misfits.push({ language: entry.language, what, problem: `${at}: ${why}` })),
  )
  // A name taken out is the published one again, which may be another's: asked until none is shared.
  for (;;) {
    const before = kept
    const clash = before.map((entry) => shared(before, entry, views))
    if (clash.every((names) => names.length === 0)) break
    kept = before.map((entry, index) => {
      const { views: named = [], ...rest } = entry
      for (const view of clash[index] ?? [])
        misfits.push({
          language: entry.language,
          what: `view “${view}”`,
          problem: `/translations/${String(index)}/views: “${viewNameIn(before, entry.language, view)}” names more than one view in ${entry.language}`,
        })
      return {
        ...rest,
        ...listed(
          'views',
          named.filter((own) => clash[index]?.includes(own.view) !== true),
        ),
      }
    })
  }
  return { kept: kept.filter((entry) => Object.keys(entry).length > 1), misfits }
}

/** A published form, or a draft of one, whose words in further languages are in its presentation. */
export interface TranslatedBundle {
  form: FormSchema
  base: FormSchema
  bindings: Pick<FormBindings, 'root' | 'actions'>
  presentation: PresentationOverrides
  policy: FormPolicy
  snapshot: Pick<MetadataSnapshot, 'kind'>
}

/** `fitTranslations` of a bundle's own: its states are the policy's, and it is in a group or none as the menu lists it. */
function fitBundle({ form, base, bindings, presentation, policy, snapshot }: TranslatedBundle): ReturnType<typeof fitTranslations> {
  const grouped = formGroup(presentation.group, bindings.root, snapshot.kind) !== null
  return fitTranslations(presentation.translations ?? [], { form, base, bindings, presentation, states: statesOf(policy), grouped })
}

/** Every reason a bundle's words in further languages do not fit its form, prefixed by where it is: what a write refuses, as it refuses a list view that does not fit (0105). */
export function translationProblems(bundle: TranslatedBundle): string[] {
  return fitBundle(bundle).misfits.map((misfit) => misfit.problem)
}

/** A bundle's words in further languages as far as they fit its form: what the studio publishes of a draft whose field or view was taken away since. */
export function fittingTranslations(bundle: TranslatedBundle): FormTranslation[] {
  return fitBundle(bundle).kept
}
