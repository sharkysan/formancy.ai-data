import { formGroup, statesOf } from '@formancy/data-core'
import type { FieldBinding, FormBindings, FormPolicy, FormTranslation, GeneratedForm, MetadataSnapshot, PresentationOverrides } from '@formancy/data-core'
import type { DemoFormId } from '../personas.js'
import { germanOf, GROUPS, RECORD } from './german-words.js'

/*
 * A demo form's German (0244): german-words.ts's words, given to the form
 * the generator made, as the presentation's `translations` hold them (0242).
 *
 * The form is walked and its words asked for, so each is under the key the
 * generator gave its column this time and in the form's order, and a word
 * nobody wrote German for stops the image's build, naming it -- as does
 * German for what the form has not. Published without, the demo would be
 * half in English and nothing would have failed.
 */

/** What of a published form its words are in. */
export interface Worded {
  form: GeneratedForm['form']
  base: GeneratedForm['form']
  bindings: FormBindings
  presentation: PresentationOverrides
  policy: FormPolicy
  snapshot: Pick<MetadataSnapshot, 'kind'>
}

/** Words asked for one by one: `of` gives each, and `lacking` and `left` say what was asked for in vain and what nobody asked for. */
class Asked {
  readonly lacking: string[] = []
  readonly left = new Set<string>()

  /** The words `given` for one kind of thing, each asked for by its key. */
  of(kind: string, given: Readonly<Record<string, string>> = {}): (key: string) => string {
    for (const key of Object.keys(given)) this.left.add(`${kind} ${key}`)
    return (key) => {
      this.left.delete(`${kind} ${key}`)
      const word = Object.hasOwn(given, key) ? given[key] : undefined
      if (word === undefined) this.lacking.push(`${kind} ${key}`)
      return word ?? ''
    }
  }
}

/** What german-words.ts calls a field by: its column, or a lookup's foreign key. */
const namedBy = (binding: FieldBinding): string => (binding.kind === 'lookup' ? binding.foreignKey : binding.column)

/** The form `id` in German, for every word a person reads of it; refuses one with a word that has none, and German for what it has not. */
export function inGerman(id: DemoFormId, { form, base, bindings, presentation, policy, snapshot }: Worded): FormTranslation {
  const german = germanOf(id)
  const asked = new Asked()
  const label = asked.of('the field over', german.fields)
  const viewName = asked.of('the view', german.views)
  const choices = Object.entries(german.options ?? {}).map(([column, given]) => [column, asked.of(`${column}'s value`, given)] as const)
  const choiceOf = (column: string) => choices.find(([own]) => own === column)?.[1] ?? asked.of(`${column}'s value`)

  const columnOf = new Map(bindings.fields.map((binding) => [binding.field, namedBy(binding)]))
  const fields = form.model.fields.map((field) => {
    const column = columnOf.get(field.key) ?? field.key
    if (field.description !== undefined) asked.lacking.push(`the help text of the field over ${column}`)
    const options = (field.options ?? []).map(({ value }) => ({ value, label: choiceOf(column)(value) }))
    return { field: field.key, label: label(column), ...(options.length === 0 ? {} : { options }) }
  })
  for (const { name } of bindings.actions ?? []) asked.lacking.push(`the action ${name}`)

  const stated = columnOf.get(policy.transitions?.field ?? '') ?? ''
  const states = statesOf(policy)
  const views = (presentation.views ?? []).map(({ name }) => ({ view: name, name: viewName(name) }))
  const sections = (base.layouts?.[0]?.nodes ?? []).flatMap((node) => ('label' in node && typeof node.label === 'string' ? [node.label] : []))
  const { schema } = bindings.root
  const group = formGroup(presentation.group, bindings.root, snapshot.kind) === null ? undefined : GROUPS[schema]
  if (group === undefined) asked.lacking.push(`the group of ${schema}`)

  const translation: FormTranslation = {
    language: 'de',
    title: german.title,
    ...(group === undefined ? {} : { group }),
    fields,
    sections: sections.map((name) => ({ anchor: { label: name, occurrence: 0 }, label: name === 'Record' ? RECORD : german.title })),
    ...(states.length === 0 ? {} : { states: states.map((state) => ({ state, label: choiceOf(stated)(state) })) }),
    ...(views.length === 0 ? {} : { views }),
  }
  const problems = [
    ...(asked.lacking.length === 0 ? [] : [`no German for ${asked.lacking.join(', ')}`]),
    ...(asked.left.size === 0 ? [] : [`German for ${[...asked.left].join(', ')}, which the form has not`]),
  ]
  if (problems.length > 0) throw new Error(`${id}: the demo has ${problems.join('; and ')}`)
  return translation
}
