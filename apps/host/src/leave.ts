import type { Text } from './say.js'
import { t, tSaid } from './say.js'
import type { Renderer } from './session.js'

/*
 * One guard over every way of leaving a form in the workspace (0047): which
 * request discards which panes, what counts as work a pane would lose, and
 * what the notice says. Pure, so the table below is the whole decision and
 * the page only asks it.
 *
 * | Request                                                        | Discards                                 |
 * |----------------------------------------------------------------|------------------------------------------|
 * | another record row; New record; Load; Duplicate record; Close  | the record's panes and every child's     |
 * | another form; Back or Forward; Sign out; another language      | those, and the records grid's deletion   |
 * | another child row; New <child>                                 | that child's panes                       |
 * | a record created in one of the record's panes                  | the record's other panes and every       |
 * |                                                                | child's but its rows saved with it       |
 * | a child row created in one of a child's panes                  | that child's other panes                 |
 * | a renderer hidden by the renderer switch                       | that renderer's panes, everywhere        |
 * | a layout or view change; paging; search; sort                  | nothing: every view stays mounted        |
 * | Drill down: going down from level n; a delete there            | every level below n (0090)               |
 * | Open under a lookup of level n's record                        | every level below n (0141)               |
 * | Drill down: going up a level                                   | nothing: every level stays mounted       |
 * | Keep my line changes, after a stale save (0155)                | that pane: the record is read again      |
 * | Load the saved record, where its rows are saved with it (0155) | its rows' changes                        |
 * | the record read again after an action over it ran (0162)       | the record's own forms: those its        |
 * |                                                                | confirmation listed without asking again |
 * | the record read again after a change of chosen records (0176)  | the same                                 |
 *
 * A deletion out, or unknown (0053), is listed with its owner's panes and
 * goes where they go, but for a renderer hidden: it is drawn by none; so is
 * an action's run out, or unknown, over the open record (0162). One
 * asked from a grid's row that is not the record open in the detail is its
 * grid's (`gridOwner`), as a run over the records chosen of its page is
 * (0166), a deletion or a change of them (0174, 0176) and a run of a CSV
 * file's lines (0185): the records grid's goes only with the grid --
 * another form, Back or Forward, Sign out -- and a child grid's with its
 * section, as that child's panes do but for its own rows and its New.
 *
 * In Drill down (0090) a level's panes, its sections' and their grids'
 * deletions are owned under the level's number (`drillOwner`, `drillBase`),
 * which `levelOf` reads back; the record and its sections are level 1, the
 * records grid level 0. What drops the record drops every level under it.
 */

/**
 * What a pane holds that a discard would lose: answers changed since it was
 * opened or saved, a save out, or a save whose outcome is unknown (0031) --
 * and, of a record or a child row, a deletion out or one that may have been
 * done and is not checked (0053); of the open record, an action's run
 * out or one that may have run and is not checked (0162); and of the
 * records grid, a change of chosen records out or one that may have been
 * made and is not checked (0176), and a page of a CSV file's lines being
 * created or lines of one that may have been created and are not checked
 * (0185).
 */
export type Work =
  'changed' | 'saving' | 'unknown' | 'deleting' | 'delete-unknown' | 'running' | 'run-unknown' | 'changing' | 'change-unknown' | 'creating' | 'create-unknown'

/** Each kind of work, as the notice says it after a pane's name. */
export const WORK = {
  changed: 'changes that are not saved.',
  saving: 'a save the server has not answered yet.',
  unknown: 'a save that may have been stored, not yet checked.',
  deleting: 'a deletion the server has not answered yet.',
  'delete-unknown': 'a deletion that may have been done, not yet checked.',
  running: 'an action the server has not answered yet.',
  'run-unknown': 'an action that may have run, not yet checked.',
  changing: 'a change the server has not answered yet.',
  'change-unknown': 'a change that may have been made, not yet checked.',
  creating: 'a page of lines the server has not answered yet.',
  'create-unknown': 'lines that may have been created, not yet checked.',
} as const satisfies Readonly<Record<Work, Text>>

/** How a renderer is written for a person. */
export const RENDERER_NAMES: Readonly<Record<Renderer, string>> = { react: 'React', angular: 'Angular' }

/**
 * A sentence of the page's: text, said as it is, though it look like a token;
 * and a record by its token, said as the key the list shows it by (0218).
 */
export type Said = ReadonlyArray<string | { record: string }>

/** The sentences that say what whoever sees the record sees. */
const SEEN = new WeakSet<Said>()

/**
 * `said`, that a record was opened or an empty form, and no more: whoever
 * sees the record sees it (0239), so the page tells it to whoever hears it
 * alone. What was discarded or created before it is another sentence, drawn.
 */
export function seen(said: Said): Said {
  SEEN.add(said)
  return said
}

/** Whether `said` is a sentence made by `seen`. */
export const saysOpened = (said: Said): boolean => SEEN.has(said)

/** A pane and what it holds, as every list of what a request would drop says it: "Order 7, React: changes that are not saved." */
export function heldSaid({ name, renderer, work }: PaneWork): Said {
  const held = work === null ? '' : t(WORK[work])
  return renderer === null
    ? tSaid('{name}: {work}', { name, work: held })
    : tSaid('{name}, {renderer}: {work}', { name, renderer: RENDERER_NAMES[renderer], work: held })
}

/** Every way a person can ask the workspace to leave what it shows. `owner` names a child section. */
export type LeaveRequest =
  | { kind: 'row'; record: string }
  | { kind: 'new' }
  /** Close (0235): the detail emptied, of `record` or of a new one. */
  | { kind: 'close'; record: string | null }
  | { kind: 'load'; record: string }
  /** Duplicate record (0107): a new record copied from `record`, which replaces the detail's. */
  | { kind: 'duplicate'; record: string }
  /** Change from a date (0115): the next version of `record`, which replaces the detail's. */
  | { kind: 'change'; record: string }
  | { kind: 'form'; title: string }
  | { kind: 'history'; direction: 'back' | 'forward' }
  | { kind: 'sign-out' }
  /** Another language (0241), which draws the workspace anew. */
  | { kind: 'language' }
  | { kind: 'child-row'; owner: string; record: string }
  | { kind: 'child-new'; owner: string; title: string }
  /**
   * The detail following a record one of its panes created: `owner`'s pane in `by` holds it already, and `rows` names the
   * owners of the rows saved with it (0155), which the save that created it carried or which are its own since: none of them
   * is another pane's work.
   */
  | { kind: 'created'; owner: string; record: string; by: Renderer; rows?: readonly string[] }
  /**
   * Keep my line changes (0155): `owner`'s pane in `by` reads `record` again at its new version, over whatever was typed into
   * it, and keeps its rows' changes.
   */
  | { kind: 'keep-rows'; owner: string; record: string; by: Renderer }
  /** Load the saved record (0155): `record` as stored, and its rows -- `rows`, their owners -- listed again as stored. */
  | { kind: 'reload-rows'; record: string; rows: readonly string[] }
  /**
   * The open record read again into its own panes once the action `label` names ran over it (0162): the run moved its version.
   * `agreed`: the renderers of the record's forms its confirmation listed, whose work the person agreed to drop when they ran it.
   */
  | { kind: 'ran'; record: string; label: string; agreed?: readonly Renderer[] }
  /** The open record read again into its own panes once a change of the chosen records changed it (0176), `agreed` as a run's. */
  | { kind: 'changed-chosen'; record: string; agreed?: readonly Renderer[] }
  | { kind: 'renderer'; hides: readonly Renderer[]; shows: string }
  /** Drill down: going down from level `below` into a row, or a new one when `record` is null, whose form is `title`; or into the record a lookup there names, by Open (0141). */
  | { kind: 'drill'; below: number; record: string | null; title: string }
  /** Drill down: deleting `record`, which drops the levels below `below`. */
  | { kind: 'drill-delete'; below: number; record: string }
  /** Drill down: going up to a level held above. */
  | { kind: 'level' }
  | { kind: 'layout' }
  | { kind: 'view' }
  | { kind: 'page' }
  | { kind: 'search' }
  | { kind: 'sort' }

/** Which panes a request drops: by owner -- `master` for the record's, or a child section's key -- and by renderer, but for the one it `keeps`. */
export interface Discarded {
  /** Every owner, the ones named, or in Drill down every level deeper than a number. */
  owners: 'all' | readonly string[] | { deeperThan: number }
  /** Owners `all` leaves out: the records grid's deletion, which a request that replaces only the record leaves where it is. */
  spares?: readonly string[]
  renderers: 'all' | readonly Renderer[]
  keeps?: { owner: string; renderer: Renderer }
  /** Of the record's forms it drops, the renderers of those the person already agreed to drop: not asked about again. */
  agreed?: readonly Renderer[]
}

/**
 * One mounted pane, as the guard sees it: whose it is, which renderer, how it
 * is named, and what it holds. A deletion is its owner's, the record's or a
 * child section's, and no renderer's (`null`): what drops its owner drops
 * it, and hiding a renderer does not.
 */
export interface PaneWork {
  owner: string
  renderer: Renderer | null
  name: Said
  work: Work | null
}

/** One form, as two lists of forms at risk name it: its owner and its renderer, whatever its work has become. */
const sameForm = (a: PaneWork, b: PaneWork): boolean => a.owner === b.owner && a.renderer === b.renderer

/** Each form once, in the order first named: a confirmation's list, gathered from the open record's forms and the Drill down levels that hold one (0053, 0094). */
export function eachOnce(forms: readonly PaneWork[]): PaneWork[] {
  return forms.filter((pane, index) => forms.findIndex((other) => sameForm(other, pane)) === index)
}

/**
 * Whether `now` names a form `listed` does not: typed into since a
 * confirmation listed what its answer drops, and so named again before
 * anything is sent (0053, 0162, 0174). A form it listed, typed into
 * further, is what the person already agreed to drop.
 */
export function unlisted(now: readonly PaneWork[], listed: readonly PaneWork[]): boolean {
  return now.some((pane) => !listed.some((other) => sameForm(other, pane)))
}

/**
 * The owner of a deletion asked from a row of `owner`'s grid that is not the
 * record open in its detail (0053): the grid's, not the detail's. A request
 * that replaces the record leaves the records grid where it is, and its
 * deletion with it; a child's grid is its section's, which goes with the
 * record.
 */
export function gridOwner(owner: string): string {
  return `${owner} grid`
}

/** What the record's requests leave: the records grid stays, and so does a deletion asked from one of its rows. */
const RECORDS_GRID: readonly string[] = [gridOwner('master')]

/** The owner of a Drill down level's own panes and of its deletion: the level, then the child form and its field. */
export function drillOwner(level: number, form: string, field: string): string {
  return `drill-${String(level)}~${form}~${field}`
}

/** What the owners of a Drill down level's child sections start with. */
export function drillBase(level: number): string {
  return `drill-${String(level)}/`
}

/**
 * The level `owner` is drawn at: a Drill down level's number, 0 for the
 * records grid, and 1 for the record and its sections. Read from the
 * owner's shape, not its start: a form may be called `drill-3`, so the
 * record's section of it is `drill-3~<field>`, while a level's own owner
 * holds a second `~` and its sections' a `/`, which no form id or field
 * key holds.
 */
export function levelOf(owner: string): number {
  const level = /^drill-([1-9]\d*)(?:\/|~[^~/]+~)/.exec(owner)
  if (level !== null) return Number(level[1])
  return owner === gridOwner('master') ? 0 : 1
}

/** What `request` would discard, or null when it discards nothing. */
export function discards(request: LeaveRequest): Discarded | null {
  switch (request.kind) {
    case 'row':
    case 'new':
    case 'close':
    case 'load':
    case 'duplicate':
    case 'change':
      return { owners: 'all', spares: RECORDS_GRID, renderers: 'all' }
    case 'form':
    case 'history':
    case 'sign-out':
    case 'language':
      return { owners: 'all', renderers: 'all' }
    case 'child-row':
    case 'child-new':
      return { owners: [request.owner], renderers: 'all' }
    case 'created': {
      // The record's own: its children are the record's, and go with it.
      const keeps = { owner: request.owner, renderer: request.by }
      // Its rows saved with it are the created record's own (0155), whichever pane typed them.
      return request.owner === 'master'
        ? { owners: 'all', spares: [...RECORDS_GRID, ...(request.rows ?? [])], renderers: 'all', keeps }
        : { owners: [request.owner], renderers: 'all', keeps }
    }
    case 'keep-rows':
      return { owners: [request.owner], renderers: [request.by] }
    case 'reload-rows':
      return { owners: request.rows, renderers: 'all' }
    case 'ran':
    case 'changed-chosen':
      // The forms a renderer draws, never the record's deletion, which a read leaves where it is; nor what its confirmation listed, already agreed to.
      return { owners: ['master'], renderers: ['react', 'angular'], agreed: request.agreed ?? [] }
    case 'renderer':
      return { owners: 'all', renderers: request.hides }
    case 'drill':
    case 'drill-delete':
      return { owners: { deeperThan: request.below }, renderers: 'all' }
    case 'level':
    case 'layout':
    case 'view':
    case 'page':
    case 'search':
    case 'sort':
      return null
  }
}

/** The panes `request` would discard that hold work, in the order given. */
export function atRisk(request: LeaveRequest, panes: readonly PaneWork[]): PaneWork[] {
  const dropped = discards(request)
  if (dropped === null) return []
  const { keeps, owners } = dropped
  const dropsOwner = (owner: string): boolean =>
    owners === 'all' ? !(dropped.spares?.includes(owner) ?? false) : 'deeperThan' in owners ? levelOf(owner) > owners.deeperThan : owners.includes(owner)
  return panes.filter(
    (pane) =>
      pane.work !== null &&
      dropsOwner(pane.owner) &&
      (dropped.renderers === 'all' || (pane.renderer !== null && dropped.renderers.includes(pane.renderer))) &&
      !(keeps !== undefined && keeps.owner === pane.owner && keeps.renderer === pane.renderer) &&
      !(pane.renderer !== null && (dropped.agreed?.includes(pane.renderer) ?? false)),
  )
}

/** The notice's lead: what was asked for, named, and that it closes the forms listed under it. */
export function lead(request: LeaveRequest): Said {
  switch (request.kind) {
    case 'row':
    case 'child-row':
      return opening(request.record)
    case 'drill':
      return request.record === null ? startingNew(request.title) : opening(request.record)
    case 'drill-delete':
      return tSaid('Deleting {record} closes these forms:', { record: { record: request.record } })
    case 'load':
      return tSaid('Loading {record} closes these forms:', { record: { record: request.record } })
    case 'duplicate':
      return tSaid('Copying {record} into a new record closes these forms:', { record: { record: request.record } })
    case 'change':
      return tSaid('Starting the next version of {record} closes these forms:', { record: { record: request.record } })
    case 'created':
      return tSaid('Opening {record}, just created in {renderer}, closes these forms:', {
        record: { record: request.record },
        renderer: RENDERER_NAMES[request.by],
      })
    case 'keep-rows':
      return tSaid("Reading {record} again in {renderer}, to keep its rows' changes, closes these forms:", {
        record: { record: request.record },
        renderer: RENDERER_NAMES[request.by],
      })
    case 'reload-rows':
      return tSaid('Loading {record} as saved, with its rows, closes these forms:', { record: { record: request.record } })
    case 'ran':
      return tSaid('Reading {record} again, since {action} ran on it, closes these forms:', { record: { record: request.record }, action: request.label })
    case 'changed-chosen':
      return tSaid('Reading {record} again, since it was changed with the chosen records, closes these forms:', { record: { record: request.record } })
    case 'new':
      return tSaid('Starting a new record closes these forms:')
    case 'close':
      return request.record === null
        ? tSaid('Closing the new record closes these forms:')
        : tSaid('Closing {record} closes these forms:', { record: { record: request.record } })
    case 'child-new':
      return startingNew(request.title)
    case 'form':
      return tSaid('Opening {title} closes these forms:', { title: request.title })
    case 'history':
      return request.direction === 'back' ? tSaid('Going back closes these forms:') : tSaid('Going forward closes these forms:')
    case 'sign-out':
      return tSaid('Signing out closes these forms:')
    case 'language':
      return tSaid('Changing the language closes these forms:')
    case 'renderer':
      return tSaid('Showing {renderer} closes these forms:', { renderer: request.shows })
    default:
      return tSaid('This closes these forms:')
  }
}

const opening = (record: string): Said => tSaid('Opening {record} closes these forms:', { record: { record } })

const startingNew = (title: string): Said => tSaid('Starting a new {title} closes these forms:', { title })
