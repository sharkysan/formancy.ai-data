import { labelledFields, linesLabels, selectionScope } from '@formancy/data-core'
import type { CsvCell, LabelMatch, LinesColumn, LinesLabelled, PolicyContext } from '@formancy/data-core'
import type { FastifyBaseLogger, FastifyRequest } from 'fastify'
import type { PublishedBundle } from '../bundle.js'
import type { OpenConnection } from '../connections.js'
import { lookupDeadline } from '../lookup-deadline.js'
import type { WriteRouteSteps } from './runtime-writes.js'
import type { WriteAnswer } from './write-once.js'

/*
 * A file's lookup columns of labels, looked up for a page of its lines
 * (0184): each lookup a column of labels fills -- no column holds its key
 * -- asked for the page's labels, each once, in one statement, under the
 * filters a create's selection of it is checked under (`selectionScope`),
 * one field after another, each bounded by the lookup deadline (0061).
 * What each label names is the port's `byLabel` answer, and what a line
 * makes of it -- the token, or its refusal -- is data-core's
 * `lineAnswers` and `lineLabelErrors`. A lookup narrowed by its record
 * (0190) is looked up under neither line's value of what narrows it, and
 * each line's token is then checked under that line's own
 * (`runtime-lines.ts`' `labelVouched`).
 */

/** A label the database could not look up, or not in time: the request is answered so, nothing written. */
export const UNLABELLED: WriteAnswer = { status: 503, body: { code: 'unavailable', message: 'A label could not be looked up. Nothing was saved.' } }

/**
 * What one field's labels name, or undefined, said in the log, where the
 * lookup failed or passed its deadline: fails closed, as a membership
 * check does. The log names the field, never a label, which is a cell.
 * No abandonment stops it, since a write goes on after its client leaves
 * (0031), and `check-lines` asks as `create-lines` does.
 */
async function labelsOf(
  field: string,
  ask: (signal: AbortSignal) => Promise<LabelMatch[]>,
  log: FastifyBaseLogger,
  lookupDeadlineMs: number,
): Promise<LabelMatch[] | undefined> {
  const deadline = lookupDeadline(lookupDeadlineMs)
  try {
    return await ask(deadline.signal)
  } catch (error) {
    if (deadline.signal.aborted && error === deadline.signal.reason)
      log.warn({ field, deadlineMs: lookupDeadlineMs }, 'a lookup could not find a label: it passed its deadline, and the database was told to stop it')
    else log.warn({ field, error: (error as Error).message }, 'a lookup could not find a label')
    return undefined
  } finally {
    deadline.clear()
  }
}

/**
 * Each lookup a file fills from labels, with what its labels on the page
 * name -- or the request's answer: a lookup that cannot be scoped for a
 * create refuses it once, in a create's words, as every line would be
 * refused alike; a lookup that could not answer, 503, nothing written. A
 * field whose labels on the page are all empty asks nothing.
 */
export async function pageLabelled(
  steps: Pick<WriteRouteSteps, 'refusal' | 'lookupDeadlineMs'>,
  request: FastifyRequest<{ Params: { id: string } }>,
  bundle: PublishedBundle,
  open: OpenConnection,
  actor: PolicyContext,
  columns: readonly LinesColumn[],
  lines: ReadonlyArray<readonly CsvCell[]>,
): Promise<{ ok: true; labelled: LinesLabelled } | { ok: false; answer: WriteAnswer }> {
  const labelled = new Map<string, LabelMatch[]>()
  if (labelledFields(columns).length === 0) return { ok: true, labelled }
  for (const [field, labels] of linesLabels(columns, lines)) {
    if (labels.length === 0) {
      labelled.set(field, [])
      continue
    }
    // A file's label picks, as its line's create does: under the lookup's condition (0189).
    const scope = selectionScope(bundle.snapshot, bundle.bindings, bundle.policy, actor, 'create', field, true)
    if (!scope.ok) return { ok: false, answer: steps.refusal(request, 'create', scope) }
    const found = await labelsOf(field, (signal) => open.lookups.byLabel(scope.config, labels, scope.filters, signal), request.log, steps.lookupDeadlineMs)
    if (found === undefined) return { ok: false, answer: UNLABELLED }
    labelled.set(field, found)
  }
  return { ok: true, labelled }
}
