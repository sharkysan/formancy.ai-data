import type { FormSchema } from '@formancy/spec'
import type { FormBindings } from '../generate/types.js'
import type { MetadataSnapshot } from '../metadata.js'
import type { ListView, StoredListView } from '../runtime.js'
import type { ActionInputPresentation, ActionPresentation } from './actions.js'
import { presentedActions } from './actions.js'
import { formGroup } from './group.js'
import { nearest } from './language.js'
import { readGeneratedLayout, same } from './layout.js'
import type { FormTranslation } from './translations.js'
import type { PresentationOverrides, StateLabel } from './types.js'

/** What of a published bundle its words are in, and what they are found by. */
export interface Worded {
  form: FormSchema
  base: FormSchema
  presentation: PresentationOverrides
  bindings: Pick<FormBindings, 'root' | 'actions'>
  snapshot: Pick<MetadataSnapshot, 'kind'>
}

/** The first of `said` that is a word: the nearest translation's, or `undefined` where none has one. */
function first<T>(said: readonly FormTranslation[], of: (entry: FormTranslation) => T | undefined): T | undefined {
  for (const entry of said) {
    const word = of(entry)
    if (word !== undefined) return word
  }
  return undefined
}

/** `form` with its title, its fields' labels, help text and options, and its sections' labels as `said` has them. */
function wordedForm(form: FormSchema, base: FormSchema, said: readonly FormTranslation[]): FormSchema {
  const fields = form.model.fields.map((field) => {
    const word = <T>(of: (entry: NonNullable<FormTranslation['fields']>[number]) => T | undefined) =>
      first(said, (entry) => {
        const own = entry.fields?.find((candidate) => candidate.field === field.key)
        return own === undefined ? undefined : of(own)
      })
    const label = word((own) => own.label)
    const description = field.description === undefined ? undefined : word((own) => own.description)
    const options = field.options?.map((option) => {
      const own = word((entry) => entry.options?.find((candidate) => candidate.value === option.value)?.label)
      return own === undefined ? option : { ...option, label: own }
    })
    return {
      ...field,
      ...(label === undefined ? {} : { label }),
      ...(description === undefined ? {} : { description }),
      ...(options === undefined ? {} : { options }),
    }
  })
  // A presentation adds, removes and reorders no section, so each is where the base has it.
  const layout = readGeneratedLayout(base)
  const anchors = layout.ok ? layout.sections.map((section) => section.anchor) : []
  const layouts = form.layouts?.map((each) => ({
    ...each,
    nodes: each.nodes.map((node, index) => {
      const label = first(said, (entry) => entry.sections?.find((section) => same(section.anchor, anchors[index]))?.label)
      return label === undefined ? node : { ...node, label }
    }),
  }))
  const title = first(said, (entry) => entry.title)
  return {
    ...form,
    ...(title === undefined ? {} : { title }),
    model: { ...form.model, fields },
    ...(layouts === undefined ? {} : { layouts }),
  }
}

/** The labels of the states: those published, in their order, each as `said` has it, then those `said` alone has. */
function wordedStates(states: readonly StateLabel[], said: readonly FormTranslation[]): StateLabel[] {
  const named = new Map(states.map(({ state, label }) => [state, label]))
  // The nearest last, so that its word is the one kept.
  for (const entry of [...said].reverse()) for (const { state, label } of entry.states ?? []) named.set(state, label)
  return [...named].map(([state, label]) => ({ state, label }))
}

/** A view under its name in `said`, with the name it is published under where that is another: what a page keeps a person's choice of it by. */
function wordedView(view: StoredListView, said: readonly FormTranslation[]): StoredListView & Pick<ListView, 'published'> {
  const name = first(said, (entry) => entry.views?.find((own) => own.view === view.name)?.name)
  return name === undefined || name === view.name ? view : { ...view, name, published: view.name }
}

/** The words of the actions the form binds, as `said` has them over those published: a sentence only where the form says one. */
function wordedActions(
  bindings: Worded['bindings'],
  published: readonly ActionPresentation[] | undefined,
  said: readonly FormTranslation[],
): ActionPresentation[] {
  return presentedActions(bindings, published).flatMap((action): ActionPresentation[] => {
    const own = published?.find((entry) => entry.action === action.name)
    const word = <T>(of: (entry: NonNullable<FormTranslation['actions']>[number]) => T | undefined) =>
      first(said, (entry) => {
        const candidate = entry.actions?.find((each) => each.action === action.name)
        return candidate === undefined ? undefined : of(candidate)
      })
    const inputs = (action.dialog?.model.fields ?? []).flatMap((field): ActionInputPresentation[] => {
      const input = own?.inputs?.find((each) => each.input === field.key)
      const label = word((entry) => entry.inputs?.find((each) => each.input === field.key)?.label)
      const help = field.description === undefined ? undefined : word((entry) => entry.inputs?.find((each) => each.input === field.key)?.description)
      const merged = {
        ...(input ?? { input: field.key }),
        ...(label === undefined ? {} : { label }),
        ...(help === undefined ? {} : { description: help }),
      }
      return Object.keys(merged).length > 1 ? [merged] : []
    })
    const label = word((entry) => entry.label)
    const confirm = action.confirm === null ? undefined : word((entry) => entry.confirm)
    const done = action.done === null ? undefined : word((entry) => entry.done)
    const merged: ActionPresentation = {
      ...(own ?? { action: action.name }),
      ...(label === undefined ? {} : { label }),
      ...(confirm === undefined ? {} : { confirm }),
      ...(done === undefined ? {} : { done }),
      ...(inputs.length === 0 ? {} : { inputs }),
    }
    return Object.keys(merged).length > 1 ? [merged] : []
  })
}

/**
 * A published bundle as somebody reads it who asks for `asked` (0242): the
 * form's title, its fields' labels, help text and option labels, its
 * sections' labels, and the presentation's group, state labels, view names
 * and actions' words, each in the nearest language the form has it in
 * (`nearest`), and as published where it has it in none. The bundle itself
 * where none of its translations answers.
 *
 * Asked once, of what a route read from the store, so everything after it
 * reads a bundle as it always has. The bindings, the policy and the
 * snapshot are the published ones, and so is every key, value and state a
 * word is for: nothing decided, written or compared depends on a language.
 * A word for something the form does not have is passed over: a write
 * refuses one (`translationProblems`), and a file edited by hand may hold it.
 */
export function inLanguage<Bundle extends Worded>(bundle: Bundle, asked: string | undefined): Bundle {
  const { presentation } = bundle
  const said = asked === undefined ? [] : nearest(presentation.translations ?? [], asked)
  if (said.length === 0) return bundle
  const group = formGroup(presentation.group, bundle.bindings.root, bundle.snapshot.kind) === null ? undefined : first(said, (entry) => entry.group)
  const states = wordedStates(presentation.states ?? [], said)
  const actions = wordedActions(bundle.bindings, presentation.actions, said)
  return {
    ...bundle,
    form: wordedForm(bundle.form, bundle.base, said),
    presentation: {
      ...presentation,
      ...(group === undefined ? {} : { group }),
      ...(states.length === 0 ? {} : { states }),
      ...(presentation.views === undefined ? {} : { views: presentation.views.map((view) => wordedView(view, said)) }),
      ...(actions.length === 0 ? {} : { actions }),
    },
  }
}

/** A bundle's form as published, then in each further language it has words in: what the header of a file of its records may be in (`headedIn`). */
export function formInEach(bundle: Worded): [FormSchema, ...FormSchema[]] {
  return [bundle.form, ...(bundle.presentation.translations ?? []).map(({ language }) => inLanguage(bundle, language).form)]
}
