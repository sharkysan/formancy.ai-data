import type { ApiValue } from '../codecs/codec.js'
import type { DriftChange } from '../drift/types.js'
import type { LookupConfig, RowFilters } from '../lookup/types.js'
import type { PolicyRefusalCode } from '../policy/types.js'
import type { Sentence } from '../sentence.js'
import type { DeleteRequest, InsertRequest, ListRequest, ReadRequest, SupersedeRequest, UpdateRequest } from './types.js'

/**
 * Why the planner produced no request, as a stable code.
 *
 * The policy's codes pass through unchanged, so an API maps one vocabulary.
 * The planner's own:
 *
 * - `drift` — the snapshot is not the one the bindings were generated from.
 *   Nothing in the bindings can be trusted to mean what it meant. Or the
 *   database as it is now stops this operation for the form as published
 *   (0041): its table, as the request described it, has changed in a way
 *   drift review's root families stop -- or, for a page of records, no
 *   longer holds the key unique and NOT NULL (0044).
 * - `invalid-bindings` — bindings that do not say what their own snapshot
 *   says: a column it lacks or types differently, an identity that is not a
 *   key, a column bound twice, a concurrency column of the wrong kind, a
 *   lookup its foreign key does not support.
 * - `operation-unavailable` — the form does not offer it: no create, no
 *   update, no delete, no confirmed concurrency, or no key a record token
 *   can carry;
 *   and no list of records whose key can be NULL, or whose rows nothing
 *   scopes while a lookup's options are filtered (0044).
 * - `invalid-request` — answers that are not an object of field keys.
 * - `invalid-record-token` — a record token that does not name a record of
 *   this form, spelled as its key holds it.
 * - `invalid-version` — an expected version this target's concurrency could
 *   never have returned.
 * - `nothing-to-update` — an update whose answers change no column.
 * - `record-not-read` — an update carrying an instant or a time the actor
 *   may read, planned without the record as read, or with another record's:
 *   both adapters read those cut to formancy's shape, and only that read
 *   tells an unedited one from a change (0040). A caller's mistake, never a
 *   person's.
 * - `not-sortable` — a list sorted by a field this actor may not sort it
 *   by: one they may not read, a lookup, or one with no order both engines
 *   can rely on (0044).
 * - `not-searchable` — a list searched where this actor may read no field a
 *   search can match (0044).
 * - `not-filterable` — a list filtered by a field this actor may not filter
 *   it by: one they may not read, a lookup, an operator its column does not
 *   offer, or a value its column cannot hold (0104).
 * - `invalid-cursor` — a page asked for after a cursor that names no key of
 *   this form, spelled as its key holds it (0108).
 * - `cursor-gone` — a page asked for after a row that is gone: deleted, or
 *   no longer inside the actor's read filter and throughs (0108). Decided
 *   from the page's own statement, never before it.
 * - `version-ended` — a change from a date of a version that has ended, as
 *   read at the version the change names (0113).
 * - `unstampable` — a column the server stamps cannot hold the signed-in
 *   person's id or the attribute it is stamped with (0153): too long for
 *   it, or text it refuses. Never cut to fit.
 */
export type PlanRefusalCode =
  | PolicyRefusalCode
  | 'drift'
  | 'invalid-bindings'
  | 'operation-unavailable'
  | 'invalid-request'
  | 'invalid-record-token'
  | 'invalid-version'
  | 'nothing-to-update'
  | 'record-not-read'
  | 'not-sortable'
  | 'not-searchable'
  | 'not-filterable'
  | 'invalid-cursor'
  | 'cursor-gone'
  | 'version-ended'
  | 'stale'
  | 'unstampable'

/** Why no request was planned, in a sentence for the person and for a log. It names fields, columns and attributes, never a value. */
export interface PlanRefusal extends Sentence {
  ok: false
  code: PlanRefusalCode
  /**
   * On a `drift` refusal of the database as it is now (0041), the changes
   * that block, for the server's log. Their messages name columns and types,
   * so they never reach the person: the sentence above is what they are told.
   */
  drift?: DriftChange[]
}

/** One answer that cannot be written, by field key, in a sentence a form can show, which never echoes the value. The codec's code where a codec refused it. */
export interface FieldError extends Sentence {
  field: string
  code: string
}

/** Every field whose answer cannot be written, in the form's order, so a person fixes them all at once. */
export interface InvalidValues extends Sentence {
  ok: false
  code: 'invalid-values'
  fieldErrors: FieldError[]
}

/**
 * A lookup selection the planner decoded and could not judge: whether the row
 * it names is one this actor may reference is a question for the database.
 *
 * The caller asks `LookupAdapter.rejects(config, tokens, filters)` before it
 * writes, and refuses the request with `rejectedSelection(field)` when the
 * answer is not empty. A token is a reference, not a permission (0012): a
 * well-formed token can name another tenant's row, and only a query under the
 * actor's filters can tell.
 */
export interface MembershipCheck {
  field: string
  config: LookupConfig
  tokens: readonly [string]
  filters: RowFilters
}

export type PlannedRead =
  | {
      ok: true
      request: ReadRequest
      /** The field keys the actor may see, for `toFormAnswers`. */
      fields: string[]
    }
  | PlanRefusal

export type PlannedInsert =
  | {
      ok: true
      request: InsertRequest
      /** The field keys the actor may see in what the insert returns; empty for an actor who may create and not read. */
      fields: string[]
      /** Every lookup selection to recheck under the actor's filters before the insert runs. */
      memberships: MembershipCheck[]
      /** Whether the insert starts the policy's state field by a move (0112), `null` when the policy names none. */
      moved: boolean | null
    }
  | InvalidValues
  | PlanRefusal

export type PlannedUpdate =
  | {
      ok: true
      request: UpdateRequest
      fields: string[]
      memberships: MembershipCheck[]
      /** Whether the update moves the policy's state field (0112), `null` when the policy names none. */
      moved: boolean | null
    }
  | InvalidValues
  | PlanRefusal

/** A change from a date planned (0113): the one request an adapter runs, and what a create of the next version rechecks and reads back. */
export type PlannedSupersede =
  | {
      ok: true
      request: SupersedeRequest
      fields: string[]
      memberships: MembershipCheck[]
      /** Whether the next version moves the policy's state field, as a create does (0112); `null` when the policy names none. */
      moved: boolean | null
    }
  | InvalidValues
  | PlanRefusal

/** A delete planned (0050): the one request an adapter runs, and nothing to recheck -- a delete selects nothing. */
export type PlannedDelete = { ok: true; request: DeleteRequest } | PlanRefusal

export type PlannedList =
  | {
      ok: true
      request: ListRequest
      /** The field keys the actor may see, for `recordPage`. */
      fields: string[]
    }
  | PlanRefusal

/** A record as a form receives it. */
export interface FormRecord {
  /**
   * The record token that addresses it in the next read or update, or `null`
   * when it has no address: a key value is NULL, which a nullable unique key
   * can hold, or the key does not fit in a token.
   */
  record: string | null
  /** The version to send back with an update, or `null` when the target has no concurrency. */
  version: string | null
  /** One answer per readable field, in the shape the generated form's control holds. */
  answers: Record<string, ApiValue>
}
