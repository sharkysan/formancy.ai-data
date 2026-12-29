import { describeSection } from './layout.js'
import type { FormTranslation, TranslatedForm } from './translations.js'
import { fitTranslations } from './translations.js'
import type { PresentationConflict, SectionAnchor } from './types.js'

/** What `carryTranslations` reads: the published words, how a key and a section are followed, the form they are carried to, and where a loss is said. */
export interface TranslationCarry {
  translations: readonly FormTranslation[]
  /** An old key's new key, followed by what it stands for, or `undefined` when it is gone (`rebase.ts`). */
  follow: (key: string) => string | undefined
  /** Whether a section anchor names one section in both bases (`rebase.ts`). */
  told: (anchor: SectionAnchor) => boolean
  /** The regenerated form, its presentation carried: its views and its actions are what is left of them. */
  into: Omit<TranslatedForm, 'states' | 'grouped'>
  /** The language at `index` lost words. */
  report: (index: number, conflict: Extract<PresentationConflict, { kind: 'translation-dropped' }>) => void
}

/** "field notes, view “Open” and state lost". */
const all = (things: readonly string[]): string => (things.length < 2 ? things.join('') : `${things.slice(0, -1).join(', ')} and ${String(things.at(-1))}`)

/**
 * A form's words in further languages carried to a regenerated base (0242):
 * a field's followed by what the field stands for, as its label is; a
 * section's by its anchor, as the presentation's own is; a view's and an
 * action's by its name, where the view or the action was carried; the
 * title, the group and the states as they are, since a regeneration changes
 * none of them. What the regenerated form has nothing for is dropped
 * (`fitTranslations`) and said, once for each language however many words
 * it lost: the field, the view or the section gone is said on its own
 * already, and the words of it in five languages are not five more news.
 */
export function carryTranslations({ translations, follow, told, into, report }: TranslationCarry): FormTranslation[] {
  const lost = translations.map((): string[] => [])
  const followed = translations.map((entry, index) => {
    const { fields, sections, ...rest } = entry
    const own = (fields ?? []).flatMap((words) => {
      const field = follow(words.field)
      if (field === undefined) lost[index]?.push(`field ${words.field}`)
      return field === undefined ? [] : [{ ...words, field }]
    })
    const held = (sections ?? []).filter((section) => {
      if (!told(section.anchor)) lost[index]?.push(`section ${describeSection(section.anchor)}`)
      return told(section.anchor)
    })
    return { ...rest, fields: own, sections: held }
  })
  // The group and the states are the form's own and the policy's, neither of which a regeneration changes.
  const { kept, misfits } = fitTranslations(followed, { ...into, states: null, grouped: true })
  for (const { language, what } of misfits) if (what !== null) lost[translations.findIndex((entry) => entry.language === language)]?.push(what)
  for (const [index, { language }] of translations.entries()) {
    const things = lost[index] ?? []
    if (things.length === 0) continue
    report(index, {
      kind: 'translation-dropped',
      language,
      resolution: 'dropped',
      message: `The words in ${language} for ${all(things)} were dropped: the regenerated form does not have ${things.length === 1 ? 'it' : 'them'}.`,
    })
  }
  return kept
}
