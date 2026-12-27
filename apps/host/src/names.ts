import { recordKey } from '@formancy/data-client'
import type { DataClient, FormRecord, lookupSources, LookupRow, LookupSource, Outcome } from '@formancy/data-client'
import type { FormSchema, RemoteOptionsAnswer } from '@formancy/spec'

/*
 * What the records in a form's lookups are called, as this page has heard
 * (0232). A stored answer is a token, and a renderer shows it until its
 * source has named it: an order opened from a list that says "Muster AG"
 * said `k1:1,1001` first, and the name a moment later.
 *
 * - **What the list said is not asked again.** A page of rows, a search and
 *   a picked record each name their records (known-records.ts); a form
 *   opened over one of them is told the name at once.
 * - **What nobody said is asked before the form is drawn**, once for every
 *   renderer, and waited for `WAITS_MS` at most: a record that can be read
 *   is not kept from the person by a list that is slow.
 * - **A record with no name is its key** (0218), never its token: one this
 *   person may not see, one that is gone, a list that did not answer.
 * - **A save forgets them all**, since it may have been the save that
 *   renamed one; the lists read again after it say them anew. A record
 *   somebody else renamed keeps the name its list shows until that is read
 *   again.
 *
 * Kept for a client, which is one sign-in's, and a form of it, whose
 * policy decides which records it names.
 */

/** How long a record read waits for the names in it. Chosen, not measured. */
export const WAITS_MS = 1000

type Sources = ReturnType<typeof lookupSources>

export interface Names {
  /** Records of `source` and what they are called: a page's, a search's, a picked one. */
  heard(source: string, rows: readonly LookupRow[]): void
  /** The records `answers` holds in the lookups of `form` asked for where the page has not heard them; settles once they came, or after `WAITS_MS`, and never rejects. */
  learn(form: FormSchema, answers: Readonly<Record<string, unknown>>): Promise<void>
  /** `sources`, answering a stored value's name from what was heard first, and its key where there is none. */
  over(sources: Sources): Sources
  forget(): void
}

/** A source's answer, a page or a list, as records and what they are called. */
function rowsOf(answer: RemoteOptionsAnswer): LookupRow[] {
  return ('options' in answer ? answer.options : answer).map(({ value, label }) => ({ token: value, label }))
}

function createNames(client: Pick<DataClient, 'resolve'>, formId: string): Names {
  const names = new Map<string, Map<string, string>>()
  /** The names asked for now, by source: one request at a time, so two renderers of one record ask once. */
  const asking = new Map<string, Promise<void>>()

  function heard(source: string, rows: readonly LookupRow[]): void {
    const had = names.get(source) ?? new Map<string, string>()
    for (const { token, label } of rows) had.set(token, label)
    names.set(source, had)
  }

  /** `tokens` of `source` heard of, `ask` asked for those that are not. */
  async function hear(source: string, tokens: readonly string[], ask: (unheard: readonly string[]) => Promise<readonly LookupRow[]>): Promise<void> {
    for (let before = asking.get(source); before !== undefined; before = asking.get(source)) await before
    const unheard = tokens.filter((token) => names.get(source)?.has(token) !== true)
    if (unheard.length === 0) return
    const asked = ask(unheard).then((rows) => heard(source, rows))
    const settled = asked.catch(() => undefined).then(() => void asking.delete(source))
    asking.set(source, settled)
    await asked
  }

  function named(name: string, source: LookupSource): LookupSource {
    return {
      ...source,
      async resolve(request) {
        if (request.kind === 'search') {
          const page = await source.resolve(request)
          heard(name, rowsOf(page))
          return page
        }
        try {
          await hear(name, request.values, async (values) => rowsOf(await source.resolve({ ...request, values })))
        } catch (error) {
          // Taken back by the renderer, which asks again; a list that did not answer is no name, and nothing a person can act on.
          if (request.signal.aborted) throw error
        }
        return request.values.map((value) => ({ value, label: names.get(name)?.get(value) ?? recordKey(value) }))
      },
    }
  }

  return {
    heard,
    async learn(form, answers) {
      const wanted = new Map<string, Set<string>>()
      for (const { key, optionsSource } of form.model.fields) {
        const token = answers[key]
        if (optionsSource === undefined || typeof token !== 'string' || token === '') continue
        wanted.set(optionsSource, (wanted.get(optionsSource) ?? new Set()).add(token))
      }
      const asked = [...wanted].map(([source, tokens]) =>
        hear(source, [...tokens], async (unheard) => {
          const answer = await client.resolve(formId, source, { operation: 'read', tokens: unheard })
          return answer.ok ? answer.value : []
        }).catch(() => undefined),
      )
      let timer: ReturnType<typeof setTimeout> | undefined
      await Promise.race([Promise.all(asked), new Promise((resolve) => (timer = setTimeout(resolve, WAITS_MS)))])
      clearTimeout(timer)
    },
    over: (sources) => Object.fromEntries(Object.entries(sources).map(([name, source]) => [name, named(name, source)])),
    forget: () => names.clear(),
  }
}

const kept = new WeakMap<object, Map<string, Names>>()

/** The names `client`'s person has heard in `formId`'s lookups. */
export function namesOf(client: Pick<DataClient, 'resolve'>, formId: string): Names {
  const forms = kept.get(client) ?? new Map<string, Names>()
  kept.set(client, forms)
  const names = forms.get(formId) ?? createNames(client, formId)
  forms.set(formId, names)
  return names
}

/** Every name `client`'s person has heard, forgotten: something they saved may be called otherwise now. */
export function forgetNames(client: object): void {
  for (const names of kept.get(client)?.values() ?? []) names.forget()
}

/** The record read, and the records in its lookups named, so that a form over it never opens on a key it could have had a name for. */
export async function readNamed(client: Pick<DataClient, 'read' | 'resolve'>, formId: string, form: FormSchema, token: string): Promise<Outcome<FormRecord>> {
  const read = await client.read(formId, token)
  if (read.ok) await namesOf(client, formId).learn(form, read.value.answers)
  return read
}
