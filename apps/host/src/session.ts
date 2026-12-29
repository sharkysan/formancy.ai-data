import type { FormEngine } from '@formancy/core'
import { fieldProblems, isUnknownWrite, lookupSources, recordKey } from '@formancy/data-client'
import type {
  DataClient,
  FormRecord,
  LookupOperation,
  PublishedForm,
  Reconciliation,
  SaveBody,
  SaveRecordChange,
  UnknownWrite,
  WriteOutcome,
} from '@formancy/data-client'
import type { Work } from './leave.js'
import type { SavedChange } from './take-back.js'
import { recordOutcome } from './with-rows.js'
import type { Stored, TakenRows, WithRows } from './with-rows.js'
import { clearedSince } from './cleared.js'
import { drawnForm } from './drawn-form.js'
import { forgetNames, namesOf, readNamed } from './names.js'
import { t } from './say.js'
import { storedInto } from './stored-answers.js'

/*
 * One pane's session: the engine that holds a person's answers, the record
 * and version it was read at, and what a save does with the server's answer
 * (0029). Framework-neutral, so the React pane and the Angular pane show one
 * set of decisions rather than each making its own:
 *
 * - **created / saved**: the same engine is kept, and each stored answer is
 *   set back into it, so the stored spelling shows (`12.5` is `12.5000` in a
 *   numeric(18,4)). The session takes the record and the new version. The
 *   form stays editable while a save is in flight -- neither renderer holds
 *   input, at 0.3.0 to 0.18.0 -- so an answer the person changed since
 *   pressing Save is newer than the stored one: it is left as it is, and the
 *   result says that changes are not saved yet. What a save changed is kept
 *   (`change`) until the form is opened again, and an Undo of it (0217,
 *   last-save.ts) is a save this form did not send: it is out as one
 *   (`during`), and what it stored comes in by the same rule (`restored`).
 *   Where either left the record in another state, and nothing was typed
 *   since, the form is drawn for that one (0220, drawn-form.ts): the same
 *   form still, with the moves of the state it is in.
 * - **stale** (409): nothing is touched. The person's draft stays in the
 *   form; `reload()` is the one way to the saved record, and it discards the
 *   draft. Nothing merges.
 * - **invalid**: the server named fields, and its sentences go onto them
 *   through `applyServerErrors` -- sentences, because the renderers print an
 *   entry verbatim, at 0.3.0 to 0.18.0 (`fieldProblems`).
 * - **refused**: anything else is the server's sentence, verbatim, and is not
 *   sent again (0015).
 * - **declined**: a refusal the deployment worded for the person (0156), its
 *   reason verbatim, about the record as a whole; one that names a field is
 *   **invalid**, its reason on the field, marked `declined` so the page
 *   says whose words they are there too. Nothing is sent again.
 * - **unknown**: the answer was lost -- by the database, said in the server's
 *   502, or between this page and the server -- and the write may have been
 *   stored (0031). Nothing is applied and nothing is sent again. An update
 *   keeps the version it sent: saving again with it is stored at most once.
 *   A create holds the form: a press sends nothing (**held**) until `check()`
 *   finds it absent or the person says to enter it again (`allowAgain()`),
 *   because the renderer owns the Save button and a second create is a
 *   second record. The hold is the form's: Load and New clear it. An update
 *   sent again at the same version and answered stale stays unknown: the
 *   record moved on, most likely by the save whose answer was lost.
 *
 * What a pane holds that leaving it would lose (`work()`, 0047): answers
 * changed since it was opened or last saved, a save still out, or a save
 * whose outcome is unknown. The workspace asks before anything drops a form
 * that holds work; `discard()` drops it, and opens the form again as it was
 * opened or last saved.
 *
 * A submit the engine refused sends nothing: the renderer already says why.
 * So does a press while the record's deletion is out (`hold`, 0053): the
 * update would race the delete -- or an action over it (0162), whose run
 * moves the version the update would name.
 * A press while a save is unanswered sends nothing either, and says so
 * (**busy**): the guard is the form's that set it, so a replaced form's save
 * settling late cannot lift it. And an answer that arrives after Load or New
 * replaced the form is not applied to the new one but still said
 * (**replaced**): a record created, or a 502's "may have been saved", is
 * something the person needs to hear about the form they left (0015).
 *
 * A record whose rows are saved with it (0155) is saved through `rows`
 * (save-set.ts) whenever its rows hold a change, or a together child
 * requires rows of a new one: the same decisions, over one
 * `POST …/records/save` that carries the record -- its answers where they
 * changed, none where they did not, which moves its version all the same
 * -- and its rows. A row's form that refuses its answers sends nothing
 * (**rows**, said by the rows' tab); so does a refusal about a row, which
 * the tab says where it is; a stale record whose own answers did not
 * change offers to keep the rows' changes (`keep`). A lost save is
 * unknown as an update's or a create's is, held as a create is where it
 * created the record. The rows are one set for every pane of the record,
 * so a press in one pane while another's save of them is out says busy,
 * and after another's lost save that created the record says held, until
 * that pane checks it or is told to enter it again: a second press of the
 * other renderer's Save would otherwise send the same rows with a second
 * record.
 */

export type Renderer = 'react' | 'angular'

/** What holds a form's Save while it is out: the record's deletion (0053), an action over it (0162) or a selection that holds it (0166), or chosen records' deletion or change that holds it (0174, 0176). */
export type HoldBy = 'delete' | 'action' | 'selection' | 'bulk'

export type SaveResult =
  | { kind: 'saved' | 'created' | 'refused' | 'declined' | 'busy' | 'replaced' | 'held' | 'rows'; message: string }
  /** `keep`: a save of the record's rows alone, stale at the record, whose rows' changes can be kept (0155). */
  | { kind: 'stale'; message: string; keep?: true }
  | { kind: 'invalid'; message: string; declined?: true }
  | { kind: 'unknown'; message: string; unknown: UnknownWrite }

/** What the page says while a save is unanswered. */
export const SAVING = 'Saving…'

/** What a pane says of a save stored as it was sent. The line that offers Undo says of which record, and of what (0217). */
export const SAVED = 'Saved.'

/** What a press says while the previous save is unanswered. */
export const BUSY = 'The previous save has not been answered yet. This press sent nothing: press Save again once it has.'

/** What a save adds when the person changed an answer while it was in flight. */
export const NEWER = 'Changes made while it was saving are still in the form, not saved.'

/** How an answer for a form Load or New has since replaced begins. */
export const REPLACED = 'The save sent before this form was replaced:'

/** What a press says when a form of the record's rows refused its answers (0155): that row is opened, its problems said there. */
export const ROW_REFUSED = 'A row saved with it has answers to fix first: it is open in its tab.'

/** What a press says while a create whose outcome is unknown holds the form. */
export const HELD = 'Nothing was sent: the last save may have been stored. Check whether it was saved first.'

/**
 * What an update says when it is stale against the very version this form's
 * unknown update sent: the record moved on, and the likeliest mover is that
 * earlier save. Not "Not saved" alone, which would let the person believe
 * nothing of theirs is stored.
 */
export const CHANGED_SINCE_UNKNOWN =
  'This save was not stored: the record has changed since it was read, perhaps by the save before it, which may have been stored. Check whether it was saved.'

/** What `check()` answers when this form has no save whose outcome is unknown. */
const nothingToCheck = (): Reconciliation => ({ ok: false, status: 0, code: 'nothing-to-check', message: t('This form has no save whose outcome is unknown.') })

export interface SessionState {
  /** The record's token, once there is one: read, or created here. */
  record: string | undefined
  /** The version the record was read or saved at, which an update sends back. */
  version: string | undefined
  /** What the form is open for, which decides the policy's lookup filter. */
  operation: LookupOperation
  /**
   * A next version (0113, 0115): the open version it follows, by token and
   * the version read, which its save ends. Absent for a record or a new one.
   */
  follows?: { record: string; version: string }
}

/** The engine on screen, and how many times the session has opened one: a new number is a new form. */
export interface Opened {
  engine: FormEngine
  generation: number
}

/** What a renderer's submit hands over, read structurally: both renderers' `SubmitOutcome` fit. */
export interface Submitted {
  ok: boolean
  data?: unknown
}

export interface SessionOptions {
  client: DataClient
  formId: string
  definition: PublishedForm
  renderer: Renderer
  /**
   * What the engine's element ids start with, before the renderer: the
   * form's id for a record's panes, `<child form>~<field>` for a child
   * section's, so two sections of one form -- or a form that is its own
   * child -- never mint one id twice (0047). `~` is in neither a form id nor
   * a field key.
   */
  namespace?: string
  /**
   * Fields drawn disabled on the host's copy: a child's field that names its
   * parent, which the page fills in. Presentation only -- the renderers still
   * submit a disabled field, and the server checks only that the parent is
   * one the person may reference (0043).
   */
  fixed?: readonly string[]
  /** The rows saved with the record (0155), where it has together children. */
  rows?: WithRows
}

function isAnswers(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Whether two answers are the same value: answers are JSON, so their JSON is. */
function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** What a save the server answered says, before anything is applied. */
function said(outcome: WriteOutcome, created: boolean): string {
  if (!outcome.ok) return outcome.message
  if (!created) return t(SAVED)
  return outcome.value.record === null ? t('Created.') : t('Created record {record}.', { record: recordKey(outcome.value.record) })
}

export function createSession({ client, formId, definition, renderer, namespace, fixed = [], rows }: SessionOptions) {
  const form = definition.form
  // One id namespace per renderer: two renderers of one document on one page
  // would otherwise mint every element id twice (formancy.ai 0095).
  const drawn = drawnForm({ definition, fixed, formId: `${namespace ?? form.id}-${renderer}` })
  // What this person writes in no operation is sent in no body: a renderer
  // submits a disabled field, and a body that echoed it would carry the
  // tenant a token alone carries (0117).
  const { unwritten } = drawn
  const allows = (operation: LookupOperation): boolean => definition.operations.includes(operation)
  const operationFor = (record: string | undefined): LookupOperation =>
    record !== undefined ? (allows('update') ? 'update' : 'read') : allows('create') ? 'create' : 'read'
  const keys = new Set(definition.form.model.fields.map((field) => field.key))
  const listeners = new Set<() => void>()

  let state: SessionState = { record: undefined, version: undefined, operation: operationFor(undefined) }
  let opened: Opened | undefined
  /** The answers as the form was opened or last saved: what "changed" is measured against. */
  let baseline: Record<string, unknown> = {}
  /** What this form's last save changed (0217); null before one, and once the form is opened again. */
  let lastChange: SavedChange | null = null
  /** The save in flight, and the generation of the form that sent it. */
  let saving: { promise: Promise<unknown>; generation: number } | undefined
  /** The last save of a form whose outcome is unknown, and whether it holds that form. */
  let lost: { write: UnknownWrite; generation: number; held: boolean } | undefined
  const lostHere = () => (lost !== undefined && lost.generation === opened?.generation ? lost : undefined)
  /** What a press says while the record's deletion, or an action over it, is out (0053, 0162): by what holds it, set by `hold`, lifted by `release`. */
  const holds = new Map<HoldBy, string>()
  /** A form opened, a save sent or a save answered: each is a change `subscribe`'s listeners hear. */
  const notify = (): void => {
    for (const listener of listeners) listener()
  }

  /** Read through a getter, so moving from create to update needs no new map -- in Angular, no new application. */
  const sources = namesOf(client, formId).over(lookupSources(client, formId, form, () => state.operation))

  /** A new engine, over `record`, or over nothing for a new one (drawn-form.ts). */
  function open(record?: FormRecord, follows?: SessionState['follows'], prefill?: Record<string, unknown>): FormEngine {
    const token = record?.record ?? undefined
    const engine = drawn.open(record, follows !== undefined, prefill)
    state = { record: token, version: record?.version ?? undefined, operation: operationFor(token), ...(follows === undefined ? {} : { follows }) }
    baseline = structuredClone(engine.value()) as Record<string, unknown>
    lastChange = null
    opened = { engine, generation: (opened?.generation ?? 0) + 1 }
    notify()
    return engine
  }

  function current(): Opened {
    if (opened === undefined) open()
    return opened as Opened
  }

  /** `stored`, the record as a save left it, taken into the form, which was sent as `sent` (stored-answers.ts): true where an answer changed since stays. */
  function take(engine: FormEngine, sent: Record<string, unknown>, stored: FormRecord): boolean {
    const { held, write, newer } = storedInto(engine.value() as Record<string, unknown>, sent, stored.answers, (key) => keys.has(key))
    if (write !== null) engine.setValue([], write)
    baseline = held
    const record = stored.record ?? undefined
    state = { record, version: stored.version ?? undefined, operation: operationFor(record) }
    return newer
  }

  /**
   * What the server answered, applied to the engine it was asked for.
   * `submitted` is the answers as the renderer handed them over, the
   * unwritten ones included: a stored answer replaces only one still as it
   * was submitted, never one the person has changed since.
   */
  function settle(
    engine: FormEngine,
    generation: number,
    submitted: Record<string, unknown>,
    at: Pick<SessionState, 'record' | 'version'>,
    outcome: WriteOutcome,
    created: boolean,
  ): SaveResult {
    if (isUnknownWrite(outcome)) {
      // Nothing is applied: the record and the version stay what they were
      // when it was sent. Only a create holds -- an update protects itself.
      lost = { write: outcome, generation, held: outcome.operation === 'create' || (outcome.operation === 'save' && outcome.version === null) }
      return { kind: 'unknown', message: outcome.message, unknown: outcome }
    }
    // Stale against the version this form's unknown update sent: the record
    // moved on, most likely by that update. Still unknown, and still checkable.
    const here = lostHere()
    if (
      !outcome.ok &&
      outcome.status === 409 &&
      outcome.code === 'stale' &&
      (here?.write.operation === 'update' || here?.write.operation === 'supersede' || (here?.write.operation === 'save' && here.write.version !== null)) &&
      here.write.record === at.record &&
      here.write.version === at.version
    ) {
      return { kind: 'unknown', message: t(CHANGED_SINCE_UNKNOWN), unknown: here.write }
    }
    // Answered: an earlier unknown save of this form is no longer the last one.
    if (here !== undefined) lost = undefined
    if (!outcome.ok) {
      if (outcome.status === 409 && outcome.code === 'stale') return { kind: 'stale', message: outcome.message }
      const problems = Object.fromEntries(Object.entries(fieldProblems(outcome)).filter(([field]) => keys.has(field)))
      if (Object.keys(problems).length === 0) return { kind: outcome.code === 'declined' ? 'declined' : 'refused', message: outcome.message }
      engine.applyServerErrors(problems)
      return { kind: 'invalid', message: outcome.message, ...(outcome.code === 'declined' ? { declined: true as const } : {}) }
    }
    // It may have renamed a record other forms look up (0232).
    forgetNames(client)
    const before = baseline
    const newer = take(engine, submitted, outcome.value)
    const { record, version } = outcome.value
    lastChange =
      created || record === null || version === null ? null : { record, over: at.version, version, before, sent: submitted, after: baseline, rows: [] }
    const message = said(outcome, created)
    return { kind: created ? 'created' : 'saved', message: newer ? `${message} ${t(NEWER)}` : message }
  }

  async function send(engine: FormEngine, generation: number, answers: Record<string, unknown>, taken: TakenRows | null): Promise<SaveResult> {
    // A copy: the answers as submitted, whatever the engine holds by the time the server answers.
    const submitted = structuredClone(answers)
    const { record, version, follows } = state
    // And what goes: every answer but those this person writes in no operation (0117) -- and, in an update, each the form no longer holds, cleared (cleared.ts).
    const sent = {
      ...Object.fromEntries(Object.entries(submitted).filter(([key]) => !unwritten.has(key))),
      ...(record !== undefined && follows === undefined ? clearedSince(baseline, submitted, (key) => keys.has(key) && !unwritten.has(key)) : {}),
    }
    if (taken !== null && rows !== undefined) {
      // With its rows (0155): its answers where they changed, none where they did not -- a touch, which moves its version.
      const moved = [...new Set([...Object.keys(submitted), ...Object.keys(baseline)])].some((key) => !same(submitted[key], baseline[key]))
      const change: SaveRecordChange =
        record === undefined ? { create: { answers: sent } } : { update: { record, version: version ?? '', answers: moved ? sent : {} } }
      const outcome = await rows.send(change, taken)
      const own = recordOutcome(outcome)
      if (current().generation !== generation) return { kind: 'replaced', message: `${t(REPLACED)} ${said(own, record === undefined)}` }
      const result = settle(engine, generation, submitted, { record, version }, own, record === undefined)
      const withRows = rows.settle(outcome, taken, result.kind === 'stale' && record !== undefined && !moved ? { ...result, keep: true } : result)
      if (lastChange !== null && outcome.ok) lastChange = { ...lastChange, rows: rows.back(taken, outcome.value) }
      return withRows
    }
    // A next version ends the one it follows and is created in one write (0113).
    const outcome =
      follows !== undefined
        ? await client.supersede(formId, { record: follows.record, version: follows.version, answers: sent })
        : record === undefined
          ? await client.create(formId, sent)
          : await client.update(formId, { record, version: version ?? '', answers: sent })
    // Load or New replaced the form while this was in flight: the answer must
    // not move the new form's record, and is still said, as the old form's.
    if (current().generation !== generation) return { kind: 'replaced', message: `${t(REPLACED)} ${said(outcome, record === undefined)}` }
    return settle(engine, generation, submitted, follows ?? { record, version }, outcome, record === undefined)
  }

  /** The record as this form was opened or last saved: its token, its version, and the answers as stored. */
  function saved(): FormRecord {
    return { record: state.record ?? null, version: state.version ?? null, answers: structuredClone(baseline) as FormRecord['answers'] }
  }

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  /** Whether the answers on screen differ from those the form was opened or last saved with. */
  function changed(): boolean {
    const now = (current().engine.value() ?? {}) as Record<string, unknown>
    return [...new Set([...Object.keys(now), ...Object.keys(baseline)])].some((key) => !same(now[key], baseline[key]))
  }

  /** The form drawn for the state its record is stored in, where that is another than it was drawn for (0220) -- and nothing typed since, here or in the rows saved with it, would go. */
  function follow(): void {
    if (state.record === undefined || changed() || rows?.carries(state.record) === true) return
    if (drawn.follow(saved())) baseline = structuredClone(current().engine.value()) as Record<string, unknown>
  }

  return {
    formId,
    definition,
    renderer,
    sources,
    changed,
    /**
     * What this form holds that leaving it would lose: a save whose outcome
     * is unknown first, then a save still out, then changed answers; null
     * when nothing would be lost.
     */
    work(): Work | null {
      const { generation } = current()
      if (lostHere() !== undefined) return 'unknown'
      if (saving?.generation === generation) return 'saving'
      return changed() ? 'changed' : null
    },
    /**
     * Drop what this form holds: open it again as it was opened or last
     * saved. A save still out is then a replaced form's, said and not applied,
     * and an unknown write's hold goes, as Load and New clear it (0031).
     */
    discard(): void {
      open(saved(), state.follows)
    },
    /**
     * The record as opened or last saved, with nothing typed since: what
     * another pane opens once this one has created a record (0047).
     */
    saved,
    /** The engine on screen. The same object between opens, so `useSyncExternalStore` can read it. */
    opened: current,
    subscribe,
    /** Whether a Save now would store work of the person's: an answer changed, or a row saved with the record (0155). What a step of the state says it saves too (0213). */
    carries: (): boolean => changed() || rows?.carries(state.record) === true,
    /** `subscribe`, and every change of the rows saved with the record: with the engine's own, everything `carries` is read from. */
    watch(listener: () => void): () => void {
      const offs = [subscribe(listener), rows?.subscribe(listener)]
      return () => {
        for (const off of offs) off?.()
      }
    },
    state: (): SessionState => ({ ...state }),
    /** A new engine over `record`, or over nothing for a new record -- or the next version of `follows` (0115). The old one, and its draft, are dropped. */
    open,
    /**
     * A new record under what the page fills in -- a child's row, its
     * parent given by `prefill` -- that starts as New record does: every
     * other field at its default (0149). Not a copy: Duplicate opens its
     * copy as handed in.
     */
    start(prefill: Record<string, unknown>): FormEngine {
      return open(undefined, undefined, prefill)
    },
    /**
     * Read the record again and open it: "Load the saved record" after a
     * stale save. Null when it opened; otherwise the server's sentence.
     */
    async reload(): Promise<string | null> {
      if (state.record === undefined) return t('There is no saved record to load: this form has not been saved yet.')
      const read = await readNamed(client, formId, form, state.record)
      if (!read.ok) return read.message
      open(read.value)
      // The rows saved with it, as stored too: their drafts went with the record's (0155).
      rows?.reload(read.value.record)
      return null
    },
    /** The guard's owners of the rows saved with the record (0155): what Load the saved record drops with it. */
    rowOwners: (): string[] => rows?.owners(state.record) ?? [],
    /** `record` as stored opened over the draft -- an unknown save's check found it -- and its rows listed again with it (0155). */
    loadStored(record: FormRecord): void {
      open(record)
      rows?.reload(record.record)
    },
    /**
     * Keep my line changes (0155): the record read again, at its new version,
     * and its rows listed again, each change kept at the version it was read
     * at, so the next save is guarded row by row. Null when it opened;
     * otherwise the server's sentence.
     */
    async keepRows(): Promise<string | null> {
      const token = state.record
      if (token === undefined || rows === undefined) return t('There is no saved record to read again.')
      const read = await readNamed(client, formId, form, token)
      if (!read.ok) return read.message
      open(read.value)
      await rows.keep(token)
      return null
    },
    /**
     * Save what the renderer submitted. Null when the engine refused it and
     * nothing was sent. A press while this form's save is unanswered sends
     * nothing and says so; a replaced form's save does not hold the new one.
     */
    async save(submitted: Submitted): Promise<SaveResult | null> {
      if (!submitted.ok || !isAnswers(submitted.data)) return null
      const { engine, generation } = current()
      if (saving?.generation === generation) return { kind: 'busy', message: t(BUSY) }
      if (lostHere()?.held === true) return { kind: 'held', message: t(HELD) }
      const holding = [...holds.values()][0]
      if (holding !== undefined) return { kind: 'held', message: holding }
      // The rows go with it where they hold a change (0155): each changed row's form submitted first, and none refusing.
      const carried = state.follows === undefined && rows?.carries(state.record) === true
      // Held by another pane's save of the same rows: the set is the record's, whichever renderer sent it.
      const held = carried ? (rows?.held(state.record) ?? null) : null
      if (held === 'busy') return { kind: 'busy', message: t(BUSY) }
      if (held === 'held') return { kind: 'held', message: t(HELD) }
      const taken = carried ? (rows?.take(state.record) ?? null) : null
      if (carried && taken === null) return { kind: 'rows', message: t(ROW_REFUSED) }
      const promise: Promise<SaveResult | null> = send(engine, generation, submitted.data, taken)
        .then((result) => {
          // A record created: the rows held for a new one are its own now, whether or not this save carried them (0155).
          if (result.kind === 'created' && state.record !== undefined) rows?.created(state.record)
          if (result.kind === 'created' || result.kind === 'saved') follow()
          return result
        })
        .finally(() => {
          // Only its own: a later form's save may hold the guard by now.
          if (saving?.promise === promise) saving = undefined
          notify()
        })
      saving = { promise, generation }
      // What holds this save's rows for every other pane: it out, then its loss where it created the record, until checked.
      if (taken !== null) rows?.holding(state.record, () => (saving?.promise === promise ? 'busy' : lostHere()?.held === true ? 'held' : null))
      notify()
      return promise
    },
    /** Whether this form's save is out, asked without opening a form: the detail's Delete waits for it (0053). */
    isSaving(): boolean {
      return saving !== undefined && saving.generation === opened?.generation
    },
    /**
     * While the record's deletion is out (0053), an action over it (0162) or
     * over a selection that holds it (0166), or a deletion or a change of
     * chosen records that holds it (0174, 0176), a press sends nothing and says `message`;
     * `release` lifts what `by` held, whatever it came to, and leaves the others'.
     */
    hold(message: string, by: HoldBy = 'delete'): void {
      holds.set(by, message)
    },
    release(by: HoldBy = 'delete'): void {
      holds.delete(by)
    },
    /**
     * What a press says while something holds this form's Save, as `hold` set
     * it -- or a create whose outcome is unknown, until it is checked (HELD);
     * undefined while nothing does: a grid's edit of the record waits as its
     * Save does (0179), and a new record's row is held with it (0180).
     */
    held: (): string | undefined => [...holds.values()][0] ?? (lostHere()?.held === true ? t(HELD) : undefined),
    /** What this form's last save changed, for an Undo of it (0217); null for a create, and where it has saved nothing since it was opened. */
    change: (): SavedChange | null => lastChange,
    /** A save of the record this form did not send -- an Undo (0217) -- is out until `sent` settles: a press of Save, a step and Delete wait for it as for the form's own. */
    during(sent: Promise<unknown>): void {
      const mine = { promise: sent, generation: current().generation }
      saving = mine
      const over = (): void => {
        if (saving === mine) saving = undefined
        notify()
      }
      sent.then(over, over)
      notify()
    },
    /** What that save stored, taken into the form as a save's own answer is: true where something typed since stays in it. */
    restored(stored: FormRecord): boolean {
      const newer = take(current().engine, baseline, stored)
      lastChange = null
      follow()
      notify()
      return newer
    },
    /** The rows saved with the record, where that save put some back (0155). */
    rowsRestored: (sent: SaveBody['rows'], stored: Stored): void => rows?.restored(sent, stored),
    /** This form's last save whose outcome is unknown, if any. */
    unknown: (): UnknownWrite | undefined => lostHere()?.write,
    /**
     * Read what that save addressed and say what it shows (0031). `absent`
     * lifts the hold: creating again is safe, the key stops a second row.
     * Nothing is sent again and nothing is opened: `present` and `changed`
     * carry the stored record for the person to choose to load.
     */
    async check(): Promise<Reconciliation> {
      const here = lostHere()
      if (here === undefined) return nothingToCheck()
      const found = await client.reconcile(formId, here.write)
      if (found.ok && found.state === 'absent' && lostHere() === here) here.held = false
      return found
    },
    /** The person has checked by their own means and says to enter it again: the next press creates. */
    allowAgain(): void {
      const here = lostHere()
      if (here !== undefined) here.held = false
    },
  }
}

export type Session = ReturnType<typeof createSession>
