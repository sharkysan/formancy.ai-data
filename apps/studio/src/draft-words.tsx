import type { ReactElement } from 'react'
import type { FormTranslation } from '@formancy/data-core'
import type { FormSchema } from '@formancy/spec'
import { labelOf } from './document.js'

/** Each word a draft has in one language, after what it is for as the draft itself calls it: "Notes: Bemerkungen". */
function saidIn(words: FormTranslation, document: FormSchema): string[] {
  const said: Array<[of: string, word: string | undefined]> = [
    ['Title', words.title],
    ['Group', words.group],
    ...(words.fields ?? []).flatMap((entry): Array<[string, string | undefined]> => {
      const field = labelOf(document, entry.field)
      return [
        [field, entry.label],
        [`Help text of ${field}`, entry.description],
        ...(entry.options ?? []).map((option): [string, string] => [`Option ${option.value} of ${field}`, option.label]),
      ]
    }),
    ...(words.sections ?? []).map((section): [string, string] => [`Section ${section.anchor.label}`, section.label]),
    ...(words.states ?? []).map((state): [string, string] => [`State ${state.state}`, state.label]),
    ...(words.views ?? []).map((view): [string, string] => [`View ${view.view}`, view.name]),
    ...(words.actions ?? []).flatMap((entry): Array<[string, string | undefined]> => [
      [`Action ${entry.action}`, entry.label],
      [`Asked before ${entry.action}`, entry.confirm],
      [`Said after ${entry.action}`, entry.done],
      ...(entry.inputs ?? []).flatMap((input): Array<[string, string | undefined]> => [
        [`${input.input} in the dialog of ${entry.action}`, input.label],
        [`Help text of ${input.input} in the dialog of ${entry.action}`, input.description],
      ]),
    ]),
  ]
  return said.flatMap(([of, word]) => (word === undefined ? [] : [`${of}: ${word}`]))
}

/**
 * A draft's words in further languages (0242), one list for each: approving
 * it puts them in front of everybody who reads the form in that language,
 * and the paper above shows none of them, so what is approved is what was
 * read. Drawn nowhere for a draft that has none.
 */
export function DraftWords({ translations, document }: { translations: readonly FormTranslation[]; document: FormSchema }): ReactElement {
  return (
    <>
      {translations.map((words) => {
        const id = `draft-words-${words.language}`
        return (
          <div key={words.language} className="draft-views">
            <h4 id={id}>In {words.language}</h4>
            <ul aria-labelledby={id}>
              {saidIn(words, document).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        )
      })}
    </>
  )
}
