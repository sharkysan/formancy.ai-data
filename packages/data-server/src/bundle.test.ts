import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createSnapshot, EMPTY_PRESENTATION, generateForm } from '@formancy/data-core'
import type { ColumnMeta, FormBindings, FormPolicy, GenerationRequest, MetadataSnapshot, NormalizedType, ObjectMeta } from '@formancy/data-core'
import type { FormSchema } from '@formancy/spec'
import { schemaHash } from '@formancy/spec'
import { describe, expect, test } from 'vitest'
import type { BundleV1, BundleV2, PublishedBundle } from './bundle.js'
import { policyProblems, validateBundle } from './bundle.js'
import { generatedProblems } from './bundle-format2.js'
import { storable } from './publishing.js'

const INT32: NormalizedType = { kind: 'integer', min: '-2147483648', max: '2147483647' }

/**
 * A pattern for "begins with exactly this text". The text holds a generated
 * source name and dots, and in a template literal `\.` is a bare `.`, which
 * matches any character: the anchor checked less than it said. CodeQL found it.
 */
function startsWith(text: string): RegExp {
  return new RegExp(`^${text.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)
}

function column(name: string, ordinal: number, type: NormalizedType, extra: Partial<ColumnMeta> = {}): ColumnMeta {
  return {
    name,
    ordinal,
    databaseType: type.kind,
    type,
    nullable: false,
    hasDefault: false,
    defaultExpression: null,
    generated: 'none',
    comment: null,
    access: { select: true, insert: true, update: true },
    ...extra,
  }
}

/** The employee table as discovered; `edit` narrows it as a revoked grant would. */
function snapshot(edit: (columns: ColumnMeta[]) => void = () => {}): MetadataSnapshot {
  const columns = [
    column('id', 1, INT32),
    column('tenant_id', 2, INT32),
    column('name', 3, { kind: 'text', maxLength: 200, lengthUnit: 'utf16-code-units', fixedLength: false }),
    column('row_version', 4, { kind: 'rowversion' }, { generated: 'rowversion' }),
  ]
  edit(columns)
  return createSnapshot({
    kind: 'sqlserver',
    serverVersion: '16.0',
    account: { user: 'dbo', login: 'sa' },
    scope: { schemas: ['sales'] },
    gaps: [],
    objects: [
      {
        ref: { schema: 'sales', name: 'employee' },
        kind: 'table',
        comment: null,
        columns,
        primaryKey: { name: 'pk_employee', columns: ['id'] },
        uniqueKeys: [],
        foreignKeys: [],
        checks: [],
        rowSecurity: 'none',
      },
    ],
  })
}

/** The request the employee form is generated from, as the proposal route normalises it. */
const REQUEST: GenerationRequest = {
  connection: 'erp',
  root: { schema: 'sales', name: 'employee' },
  formId: 'employee',
  title: 'Employee',
  lookups: [],
  pinned: [],
}

/** A bundle that is right in every way; each test breaks one thing. */
function good(taken: MetadataSnapshot = snapshot()): BundleV2 {
  const { form, bindings } = generateForm(taken, REQUEST)
  const policy: FormPolicy = {
    version: 1,
    operations: { read: ['clerk'], create: ['clerk'], update: ['clerk'] },
    fields: { id: { read: ['clerk'], write: ['clerk'] }, name: { read: ['clerk'], write: ['clerk'] }, tenant_id: { read: ['clerk'], write: [] } },
    rowFilters: [{ column: 'tenant_id', attribute: 'tenant' }],
    lookups: {},
  }
  return { format: 2, connection: 'erp', generation: REQUEST, base: form, presentation: EMPTY_PRESENTATION, form, bindings, policy, snapshot: taken }
}

/** The same bundle as published before 0030: no request, no base, no presentation. */
function before0030(): BundleV1 {
  const { generation: _generation, base: _base, presentation: _presentation, ...parts } = good()
  return { ...parts, format: 1 }
}

const copy = <T extends PublishedBundle>(bundle: T): T => JSON.parse(JSON.stringify(bundle)) as T

/**
 * A generated form as a release before 0118 stored it: spec 3, which holds
 * no `step` -- a whole number's since 0120 -- so the step goes with it.
 */
function asSpec3(form: FormSchema): void {
  form.specVersion = '3'
  for (const field of form.model.fields) delete field.step
}

describe('validateBundle', () => {
  // The baseline: a generated form, its bindings, a fitting policy and the
  // snapshot they came from are publishable. A validator that refused this
  // would refuse every real publish.
  test('accepts a bundle generated and published as intended', () => {
    expect(validateBundle(good())).toEqual({ ok: true, bundle: good() })
  })

  // The store is files on a volume. An edited column type would reach the
  // planner, which trusts the snapshot it reads types from. Recomputing the
  // fingerprint is what notices.
  test('refuses a snapshot edited after it was taken', () => {
    const edited = copy(good())
    const name = edited.snapshot.objects[0]?.columns.find((entry) => entry.name === 'name')
    if (name !== undefined) name.type = { kind: 'text', maxLength: 4000, lengthUnit: 'utf16-code-units', fixedLength: false }
    const outcome = validateBundle(edited)
    expect(outcome.ok).toBe(false)
    expect(outcome.ok ? [] : outcome.problems).toContainEqual(expect.stringMatching(/does not hash to its own fingerprint/))
  })

  // A bundle published before contract v2 (0026) holds text with no length
  // unit, and its fingerprint is its own, so the hash check passes. Served, it
  // would hand the planner a codec that counts in no unit.
  test('a bundle whose snapshot predates contract v2 is refused, not served', () => {
    const old = copy(good())
    const name = old.snapshot.objects[0]?.columns.find((entry) => entry.name === 'name')
    if (name?.type.kind === 'text') delete (name.type as { lengthUnit?: unknown }).lengthUnit
    const { fingerprint: _stale, ...rest } = old.snapshot
    // Rehashed as the contract hashes it, so only the shape is wrong.
    old.snapshot.fingerprint = schemaHash({ kind: rest.kind, account: rest.account.user, objects: rest.objects, gaps: rest.gaps })
    old.bindings.snapshotFingerprint = old.snapshot.fingerprint
    expect(validateBundle(old)).toEqual({
      ok: false,
      problems: ['the snapshot is not one a catalog could produce: sales.employee: column name has no text length unit'],
    })
  })

  // A bundle published before 0027 has version-1 bindings, whose one
  // `writable` flag cannot say which operation a field is written on, and a
  // snapshot with no account and no privileges. Its own fingerprint still
  // matches, so only the shape gives it away. Served, the runtime would read
  // `writes` that are not there; refused, with what the operator does about it.
  test('a bundle published before 0027 is refused with "republish", and its policy is not read against bindings it cannot fit', () => {
    const old = copy(good()) as unknown as {
      bindings: { version: number; fields: Array<Record<string, unknown>>; snapshotFingerprint: string }
      snapshot: {
        account?: unknown
        fingerprint: string
        objects: Array<{ rowSecurity?: unknown; columns: Array<{ access?: unknown }> }>
        kind: string
        gaps: unknown[]
      }
    }
    old.bindings.version = 1
    for (const field of old.bindings.fields) {
      field['writable'] = (field['writes'] as { create: boolean }).create
      delete field['writes']
    }
    delete old.snapshot.account
    for (const object of old.snapshot.objects) {
      delete object.rowSecurity
      for (const entry of object.columns) delete entry.access
    }
    old.snapshot.fingerprint = schemaHash({ kind: old.snapshot.kind, objects: old.snapshot.objects, gaps: old.snapshot.gaps })
    old.bindings.snapshotFingerprint = old.snapshot.fingerprint
    expect(validateBundle(old)).toEqual({
      ok: false,
      problems: [
        'the snapshot is not one a catalog could produce: sales.employee: column id has no access; it was taken before 0027',
        'bindings version 1 were published before 0027 (per-operation writes); republish the form',
      ],
    })
    // Bindings alone, from a current snapshot: the same remedy.
    const versionOne = copy(good())
    ;(versionOne.bindings as { version: number }).version = 1
    expect(validateBundle(versionOne)).toEqual({
      ok: false,
      problems: ['bindings version 1 were published before 0027 (per-operation writes); republish the form'],
    })
  })

  // Every form published before 0158 is a bundle whose snapshot's scope never
  // asked for routines, and the server hashes that snapshot again on every
  // read (0019). The file is one such bundle, written by data-server and
  // data-core at 4a979d6, the release before 0158; its snapshot has no gaps,
  // which snapshot.test.ts's literal holds on an object, a schema and the
  // scope. Were an absent list hashed as an empty one, or every scope made
  // to say whether it asked, this bundle would be refused on read as a
  // snapshot edited after it was taken -- and so would every published form,
  // until republished.
  test('a bundle published before 0158 still validates, with the fingerprint it was published with', () => {
    const stored = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'bundle-before-0158.json'), 'utf8')) as BundleV2
    expect(stored.snapshot.fingerprint).toBe('4352314541a9b84b83d3311f61160b517d97e332ec5860b2cff7104e1d8a4392')
    expect(stored.snapshot).not.toHaveProperty('routines')
    expect(validateBundle(stored)).toEqual({ ok: true, bundle: stored })
  })

  // Every form published with an action before 0167 is a bundle whose
  // snapshot records routines and says nothing of whether the engine calls
  // one given a NULL. The file is one such bundle, written by data-core and
  // data-server at 7343512, the release before 0167: `note` bound over
  // note_order. Read, it validates with the fingerprint it was published
  // with; written again -- an approval, a policy edit -- its base and
  // bindings are still what the generator makes of its request and
  // snapshot (`generatedProblems`), and a run's planner asks the same
  // generator of the stored binding (data-core's plan.test.ts, whose
  // routines say nothing of it either). So it serves as it did, and
  // whether note_order is STRICT its run's description still says (0160).
  // Were an absent fact hashed as a value, the bundle would be refused on
  // read; were a routine that does not say refused, on every write and
  // every run. Watched failing on 2026-11-19 with an unknown routine read
  // as one not called: "expected [ Array(1) ] to deeply equal []", the
  // bindings not what the generator makes of them.
  test('a bundle that bound an action before 0167 still validates and regenerates, with the fingerprint and bindings it was published with', () => {
    const stored = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'bundle-before-0167.json'), 'utf8')) as BundleV2
    expect(stored.snapshot.fingerprint).toBe('470a16632ca9ff382cf791beddfeb534412e5a138a89e8ca4e0c8dc4af77b493')
    expect(stored.snapshot.routines?.[0]).not.toHaveProperty('onNull')
    expect(stored.bindings.actions?.map((action) => action.name)).toEqual(['note'])
    expect(validateBundle(stored)).toEqual({ ok: true, bundle: stored })
    expect(generatedProblems(stored)).toEqual([])
  })

  // A snapshot discovered with routines (0158) is published like any other:
  // what it records of a routine is in its fingerprint, and the generator
  // reads none of it, so the form and bindings are the ones the same tables
  // make without routines -- and a routine edited after discovery is refused
  // as any edit is.
  test('a bundle whose snapshot records routines validates, its form the one made without them, and an edited routine is refused', () => {
    const withRoutines = (): MetadataSnapshot => {
      const { fingerprint: _fingerprint, ...taken } = snapshot()
      return createSnapshot({
        ...taken,
        scope: { schemas: ['sales'], routines: true },
        routines: [
          {
            ref: { schema: 'sales', name: 'retire_employee', signature: '' },
            kind: 'procedure',
            parameters: [{ name: '@employee_id', mode: 'in', databaseType: 'int', typeId: '56:4:10:0', type: INT32, hasDefault: null }],
            effects: 'writes',
            returns: 'void',
            result: null,
            reach: 'owner',
            executable: true,
          },
        ],
      })
    }
    const recorded = good(withRoutines())
    expect(validateBundle(recorded)).toEqual({ ok: true, bundle: recorded })
    expect([recorded.form, recorded.bindings.fields]).toEqual([good().form, good().bindings.fields])
    const edited = copy(recorded)
    const routine = edited.snapshot.routines?.[0]
    if (routine !== undefined) routine.executable = false
    const outcome = validateBundle(edited)
    expect(outcome.ok ? [] : outcome.problems).toContainEqual(expect.stringMatching(/does not hash to its own fingerprint/))
  })

  // A tenant filter on a column the account may not read turns every request
  // into permission-denied once published; refused at publish, where the
  // administrator can still change the policy or the grant (0027). The same
  // for a lookup's filter on its target.
  test('a row filter on a column the account may not read is refused at publish', () => {
    const blind = good(
      snapshot((columns) => {
        const tenant = columns.find((entry) => entry.name === 'tenant_id')
        if (tenant !== undefined) tenant.access = { select: false, insert: true, update: true }
      }),
    )
    const outcome = validateBundle(blind)
    expect(outcome.ok ? [] : outcome.problems).toContainEqual("policy: rowFilters tenant_id is a column this connection's account may not read")
  })

  // The root's row filter is written from the trusted context on every
  // create (the planner's pinned values), so a filter on a column the account
  // may read and not INSERT turns every create into permission-denied. The
  // generator blocks create for a pin it was told of; a bundle posted
  // directly names its policy only here. A form that offers no create is
  // unaffected.
  test('a row filter on a column the account may not insert is refused while the form offers create', () => {
    const uninsertable = snapshot((columns) => {
      const tenant = columns.find((entry) => entry.name === 'tenant_id')
      // A default keeps create offered by the generator, which was not told the column is pinned.
      if (tenant !== undefined) Object.assign(tenant, { hasDefault: true, defaultExpression: '1', access: { select: true, insert: false, update: true } })
    })
    const offered = good(uninsertable)
    expect(offered.bindings.operations.create).toBe(true)
    const outcome = validateBundle(offered)
    expect(outcome.ok ? [] : outcome.problems).toEqual([
      "policy: rowFilters tenant_id is a column this connection's account may not insert, and every create writes it",
    ])

    const readOnly = copy(offered)
    readOnly.bindings.operations.create = false
    readOnly.policy.operations.create = []
    expect(validateBundle(readOnly)).toMatchObject({ ok: true })
  })

  // A filter compares a column's canonical value exactly (0028), so one on a
  // boolean, a timestamp or a column the target lacks cannot be applied: the
  // planner refuses every request it scopes, and the form would be published
  // with a lookup that is 500 on every search. Refused at publish, by the
  // same rowFilterColumnProblem the planner and the studio ask.
  test('a lookup or root filter on a column a filter cannot compare is refused at publish, naming it', () => {
    const text = { kind: 'text', maxLength: 200, lengthUnit: 'utf16-code-units', fixedLength: false } as const
    const taken = createSnapshot({
      kind: 'sqlserver',
      serverVersion: '16.0',
      account: { user: 'dbo', login: 'sa' },
      scope: { schemas: ['sales'] },
      gaps: [],
      objects: [
        {
          ref: { schema: 'sales', name: 'customer' },
          kind: 'table',
          comment: null,
          columns: [column('id', 1, INT32), column('name', 2, text), column('active', 3, { kind: 'boolean' }, { databaseType: 'bit' })],
          primaryKey: { name: 'pk_customer', columns: ['id'] },
          uniqueKeys: [],
          foreignKeys: [],
          checks: [],
          rowSecurity: 'none',
        },
        {
          ref: { schema: 'sales', name: 'order' },
          kind: 'table',
          comment: null,
          columns: [
            column('id', 1, INT32),
            column('customer_id', 2, INT32),
            column('placed_at', 3, { kind: 'timestamp', withTimeZone: true, precision: 7 }, { databaseType: 'datetimeoffset' }),
            column('row_version', 4, { kind: 'rowversion' }, { generated: 'rowversion' }),
          ],
          primaryKey: { name: 'pk_order', columns: ['id'] },
          uniqueKeys: [],
          foreignKeys: [
            {
              name: 'fk_order_customer',
              columns: ['customer_id'],
              references: { table: { schema: 'sales', name: 'customer' }, columns: ['id'] },
              onUpdate: 'no-action',
              onDelete: 'no-action',
              enforced: true,
              validated: true,
            },
          ],
          checks: [],
          rowSecurity: 'none',
        },
      ],
    })
    const { form, bindings } = generateForm(taken, {
      connection: 'erp',
      root: { schema: 'sales', name: 'order' },
      formId: 'order',
      title: 'Order',
      lookups: [{ foreignKey: 'fk_order_customer', display: ['name'] }],
    })
    const lookup = bindings.fields.find((binding) => binding.kind === 'lookup')?.field ?? ''
    const fields = Object.fromEntries(bindings.fields.map((binding) => [binding.field, { read: ['clerk'], write: ['clerk'] }]))
    const policy = (rowFilters: FormPolicy['rowFilters'], rules: FormPolicy['rowFilters']): FormPolicy => ({
      version: 1,
      operations: { read: ['clerk'], create: [], update: [] },
      fields,
      rowFilters,
      lookups: { [lookup]: rules },
    })
    const bundle = (chosen: FormPolicy): BundleV1 => ({ format: 1, connection: 'erp', form, bindings, policy: chosen, snapshot: taken })

    expect(validateBundle(bundle(policy([], [{ column: 'id', attribute: 'tenant' }])))).toMatchObject({ ok: true })
    const flagged = validateBundle(
      bundle(
        policy(
          [],
          [
            { column: 'active', attribute: 'tenant' },
            { column: 'region', attribute: 'tenant' },
          ],
        ),
      ),
    )
    expect(flagged.ok ? [] : flagged.problems).toEqual([
      expect.stringMatching(startsWith(`policy: lookups.${lookup} active is bit, which a row filter cannot compare`)),
      `policy: lookups.${lookup} customer has no column region`,
    ])
    const stamped = validateBundle(bundle(policy([{ column: 'placed_at', attribute: 'tenant' }], [])))
    expect(stamped.ok ? [] : stamped.problems).toContainEqual(
      expect.stringMatching(/^policy: rowFilters placed_at is datetimeoffset, which a row filter cannot compare/),
    )
  })

  // A through scopes the form's own rows by a lookup's filter on its target
  // (0043). Over a lookup that offers every row it scopes nothing; over a
  // text key it compares two columns whose collations the snapshot does not
  // record. Either would be published as a tenant boundary nothing enforces,
  // so each is refused at publish -- and with a filter over an integer key
  // the same form publishes.
  test('a through over a lookup that offers every row, or over a text key, is refused at publish', () => {
    const text = { kind: 'text', maxLength: 20, lengthUnit: 'utf16-code-units', fixedLength: false } as const
    const taken = (key: NormalizedType) =>
      createSnapshot({
        kind: 'sqlserver',
        serverVersion: '16.0',
        account: { user: 'dbo', login: 'sa' },
        scope: { schemas: ['sales'] },
        gaps: [],
        objects: [
          {
            ref: { schema: 'sales', name: 'order' },
            kind: 'table',
            comment: null,
            columns: [column('id', 1, key), column('tenant_id', 2, INT32), column('placed', 3, { kind: 'date' })],
            primaryKey: { name: 'pk_order', columns: ['id'] },
            uniqueKeys: [],
            foreignKeys: [],
            checks: [],
            rowSecurity: 'none',
          },
          {
            ref: { schema: 'sales', name: 'order_line' },
            kind: 'table',
            comment: null,
            columns: [column('order_id', 1, key), column('line_no', 2, INT32), column('row_version', 3, { kind: 'rowversion' }, { generated: 'rowversion' })],
            primaryKey: { name: 'pk_order_line', columns: ['order_id', 'line_no'] },
            uniqueKeys: [],
            foreignKeys: [
              {
                name: 'fk_order_line_order',
                columns: ['order_id'],
                references: { table: { schema: 'sales', name: 'order' }, columns: ['id'] },
                onUpdate: 'no-action',
                onDelete: 'cascade',
                enforced: true,
                validated: true,
              },
            ],
            checks: [],
            rowSecurity: 'none',
          },
        ],
      })
    const bundle = (key: NormalizedType, rules: FormPolicy['rowFilters']): BundleV1 => {
      const snapshotted = taken(key)
      const { form, bindings } = generateForm(snapshotted, {
        connection: 'erp',
        root: { schema: 'sales', name: 'order_line' },
        formId: 'order-line',
        title: 'Line',
        lookups: [{ foreignKey: 'fk_order_line_order', display: ['placed'] }],
      })
      const fields = Object.fromEntries(bindings.fields.map((binding) => [binding.field, { read: ['clerk'], write: ['clerk'] }]))
      const policy: FormPolicy = {
        version: 1,
        operations: { read: ['clerk'], create: [], update: [] },
        fields,
        rowFilters: [],
        lookups: { order: rules },
        through: ['order'],
      }
      return { format: 1, connection: 'erp', form, bindings, policy, snapshot: snapshotted }
    }
    const tenant = [{ column: 'tenant_id', attribute: 'tenant' }]

    expect(validateBundle(bundle(INT32, tenant))).toMatchObject({ ok: true })
    const everyRow = validateBundle(bundle(INT32, []))
    expect(everyRow.ok ? [] : everyRow.problems).toEqual(['policy: through: order scopes nothing, because lookups.order is [], every row of sales.order'])
    const textKey = validateBundle(bundle(text, tenant))
    expect(textKey.ok ? [] : textKey.problems).toEqual([
      'policy: through: order joins sales.order_line.order_id and sales.order.id, which a through cannot compare: only integer, decimal, uuid and date keys are compared without a collation, and the snapshot records none',
    ])
  })

  // Bindings from one snapshot over another describe columns that may not exist.
  test('refuses bindings generated from another snapshot', () => {
    const mixed = copy(good())
    mixed.bindings.snapshotFingerprint = '0'.repeat(64)
    expect(validateBundle(mixed)).toMatchObject({ ok: false, problems: [expect.stringMatching(/not generated from this snapshot/)] })
  })

  // A rule nobody enforces is worse than no rule, because somebody believes it.
  test('refuses a policy that does not fit the bindings', () => {
    const loose = copy(good())
    loose.policy.fields['ghost'] = { read: ['clerk'], write: [] }
    expect(validateBundle(loose)).toMatchObject({ ok: false, problems: [expect.stringMatching(/^policy: .*ghost/)] })
  })

  // A form formancy cannot render, and bindings naming a field the form lacks.
  test('refuses a form formancy rejects, and a binding to a field the form does not have', () => {
    const broken = copy(good())
    const binding = broken.bindings.fields.find((entry) => entry.field === 'name')
    if (binding !== undefined) binding.field = 'ghost'
    const missing = validateBundle(broken)
    expect(missing.ok ? [] : missing.problems).toContainEqual(expect.stringMatching(/bindings name ghost, which the form does not have/))
    const invalid = copy(before0030()) as unknown as { form: { specVersion: string } }
    invalid.form.specVersion = '99'
    expect(validateBundle(invalid)).toMatchObject({ ok: false, problems: [expect.stringMatching(/^form: /)] })
  })

  // A stored version is held to a spec version this server serves (0118):
  // spec 5 and spec 7, which the generator writes -- 7 for a form that
  // narrows a lookup, bundle-narrowed.test.ts's (0193) -- and spec 3, which
  // every release before 0118 wrote. @formancy/spec's validator accepts a spec 4 document
  // too, which no release generated, so a version edited on the volume to
  // spec 4 -- its base and form alike, which every other read check
  // compares -- is refused as one nobody generated. A construct of a later
  // version in a spec 3 document is refused with this server's reason, not
  // upstream's advice to change the document's version. Watched failing
  // before the check (0042): the first edit validated, the second was
  // refused only as a form that is not its base, and the last two carried
  // upstream's advice.
  test('a form or base in a spec version this server does not serve is refused', () => {
    const only = 'and this server serves only spec "5" and spec "7", the versions it generates, and spec "3", which it generated before (0118, 0193)'
    const stepped = (form: FormSchema) => {
      const id = form.model.fields.find((field) => field.key === 'id')
      if (id !== undefined) id.step = 1
    }
    const four = copy(good())
    for (const form of [four.base, four.form]) {
      form.specVersion = '4'
      stepped(form)
    }
    expect(validateBundle(four)).toEqual({ ok: false, problems: [`form: is spec "4", ${only}`] })
    const base = copy(good())
    base.base.specVersion = '4'
    expect(validateBundle(base)).toEqual({ ok: false, problems: [`base: is spec "4", ${only}`] })
    const construct = copy(good())
    for (const form of [construct.base, construct.form]) {
      asSpec3(form)
      stepped(form)
    }
    expect(validateBundle(construct)).toEqual({ ok: false, problems: [`form: /model/fields/0/step needs spec "4", ${only}`] })
    const masked = copy(good())
    for (const form of [masked.base, masked.form]) asSpec3(form)
    const name = masked.base.model.fields.find((field) => field.key === 'name')
    if (name !== undefined) name.mask = 'aaa'
    expect(validateBundle(masked)).toEqual({ ok: false, problems: [`base: /model/fields/2/mask needs spec "4", ${only}`] })
    // Every other refusal is still the validator's own sentence, and a form
    // that is not an object, or says no version, is the validator's to name.
    const misspelt = copy(good()) as unknown as { form: Record<string, unknown> }
    misspelt.form['colour'] = 'red'
    expect(validateBundle(misspelt)).toEqual({ ok: false, problems: ['form: Unknown property "colour". Check the spelling, or remove it.'] })
    const unversioned = copy(good()) as unknown as { base: Record<string, unknown> }
    delete unversioned.base['specVersion']
    expect(validateBundle(unversioned)).toEqual({ ok: false, problems: ['base: Missing required property "specVersion".'] })
    const absent = copy(good()) as unknown as { form: unknown }
    absent.form = null
    expect(validateBundle(absent)).toMatchObject({ ok: false, problems: [expect.stringMatching(/^form: /)] })
  })

  // @formancy/spec 0.14.0's validator accepts spec 6 (formancy.ai 0239),
  // which no release of this server generated, so a version edited on the
  // volume to "6" is refused as one at "4" is, and spec 6's one construct,
  // a time's or an instant's `precision` (formancy.ai 0238), in a spec 5
  // document with this server's reason rather than the validator's advice
  // to move the document to "6". Watched failing with "6" among the
  // versions served, when the edited version was served, and with the
  // validator's sentence passed through, which said to change it to "6".
  test('a form or base edited to spec 6, or given a precision, is refused', () => {
    const only = 'and this server serves only spec "5" and spec "7", the versions it generates, and spec "3", which it generated before (0118, 0193)'
    const timed = () =>
      good(
        snapshot((columns) => {
          columns.push(column('hired_at', 5, { kind: 'timestamp', withTimeZone: true, precision: 6 }))
        }),
      )
    expect(validateBundle(timed())).toEqual({ ok: true, bundle: timed() })
    const six = copy(timed())
    for (const form of [six.base, six.form]) form.specVersion = '6'
    expect(validateBundle(six)).toEqual({ ok: false, problems: [`form: is spec "6", ${only}`] })
    const precise = copy(timed())
    const at = precise.base.model.fields.findIndex((field) => field.key === 'hired_at')
    expect(precise.base.model.fields[at]).toMatchObject({ type: 'datetime' })
    for (const form of [precise.base, precise.form]) {
      const hired = form.model.fields.find((field) => field.key === 'hired_at')
      if (hired !== undefined) hired.precision = 6
    }
    expect(validateBundle(precise)).toEqual({ ok: false, problems: [`form: /model/fields/${String(at)}/precision needs spec "6", ${only}`] })
  })

  // The move to spec 5 keeps every version stored before it (0118): one a
  // release before 0118 wrote says spec 3, and is served as it was stored,
  // since a read never compares a base with what this release generates.
  // A spec 5 one is served with its help text, and help text in a spec 3
  // document is a later spec's construct, refused as one. Watched failing
  // with spec 3 left out of the versions served: the version stored before
  // was refused as spec "3".
  test('a version stored at spec 3 before the move is served, and one at spec 5 with its help text', () => {
    const stored = copy(good())
    for (const form of [stored.base, stored.form]) asSpec3(form)
    expect(validateBundle(stored)).toEqual({ ok: true, bundle: stored })
    const described = good(
      snapshot((columns) => {
        const name = columns.find((column) => column.name === 'name')
        if (name !== undefined) name.comment = 'What the employee is called.'
      }),
    )
    expect(described.form.model.fields.find((field) => field.key === 'name')).toMatchObject({ description: 'What the employee is called.' })
    expect(validateBundle(described)).toEqual({ ok: true, bundle: described })
    const backdated = copy(described)
    for (const form of [backdated.base, backdated.form]) asSpec3(form)
    expect(validateBundle(backdated)).toEqual({
      ok: false,
      problems: [
        'form: /model/fields/2/description needs spec "5", and this server serves only spec "5" and spec "7", the versions it generates, and spec "3", which it generated before (0118, 0193)',
      ],
    })
  })

  // Shapes a hand edit or a bad client could produce, each refused with a reason.
  test('refuses what is not a bundle at all', () => {
    expect(validateBundle(null)).toEqual({ ok: false, problems: ['a bundle is an object'] })
    expect(validateBundle([])).toEqual({ ok: false, problems: ['a bundle is an object'] })
    const partial = { ...copy(good()), format: 3, connection: '', policy: undefined }
    const outcome = validateBundle(partial)
    expect(outcome.ok ? [] : outcome.problems).toEqual(
      expect.arrayContaining(['format must be 1 or 2', 'connection must name a connection', 'snapshot, bindings and policy must all be present']),
    )
    const impossible = copy(good())
    impossible.snapshot.objects.push(copy(good()).snapshot.objects[0] as never)
    expect(validateBundle(impossible)).toMatchObject({ ok: false, problems: [expect.stringMatching(/not one a catalog could produce/)] })
  })

  // Inside an object that is a bundle, a part of another shape than the
  // check reads: bindings whose fields, root, operations or identity a hand
  // edit left as something else. Each is a problem with a reason, in both
  // formats, never an exception: a check that threw would answer every
  // read of the form with whatever the exception said, the store's path
  // or a property name, through the server's default 500. Watched failing:
  // each of these threw a TypeError.
  test('refuses bindings of another shape with a reason, and never throws', () => {
    const edits: Record<string, (bindings: Record<string, unknown>) => void> = {
      'fields null': (bindings) => (bindings['fields'] = null),
      'fields an object': (bindings) => (bindings['fields'] = {}),
      'a field null': (bindings) => (bindings['fields'] = [null]),
      'root null': (bindings) => (bindings['root'] = null),
      'operations null': (bindings) => (bindings['operations'] = null),
      'identity a number': (bindings) => (bindings['identity'] = 1),
    }
    for (const [name, edit] of Object.entries(edits)) {
      for (const bundle of [copy(good()), copy(before0030())]) {
        edit(bundle.bindings as unknown as Record<string, unknown>)
        let outcome: ReturnType<typeof validateBundle> | undefined
        expect(() => (outcome = validateBundle(bundle)), name).not.toThrow()
        expect(outcome, name).toMatchObject({ ok: false, problems: expect.arrayContaining([expect.any(String)]) })
      }
    }
  })
})

describe('a format-2 bundle (0030)', () => {
  // Every format-1 version already published is still served: refusing them
  // on read would take forms down on upgrade that nothing about the database
  // changed for. Format 1 cannot be regenerated, which the routes say.
  test('format 1 still validates', () => {
    expect(validateBundle(before0030())).toEqual({ ok: true, bundle: before0030() })
  })

  // The served form must be the base with its presentation applied. An edit
  // to any of the three on the volume would serve a form nobody published,
  // or carry to the next regeneration a patch over a base that never was.
  test('an edited form, base or presentation is refused on read', () => {
    const mismatch = 'form: is not the base with its presentation applied; the form, the base or the presentation was edited'
    const form = copy(good())
    form.form.title = 'Staff'
    expect(validateBundle(form)).toEqual({ ok: false, problems: [mismatch] })
    const base = copy(good())
    const named = base.base.model.fields.find((field) => field.key === 'name')
    if (named !== undefined) named.label = 'Full name'
    expect(validateBundle(base)).toEqual({ ok: false, problems: [mismatch] })
    const presentation = copy(good())
    presentation.presentation = { version: 1, fields: [{ field: 'name', anchor: { kind: 'column', column: 'name' }, label: 'Full name' }], sections: [] }
    expect(validateBundle(presentation)).toEqual({ ok: false, problems: [mismatch] })
    const anchored = copy(presentation)
    anchored.form = JSON.parse(JSON.stringify(anchored.form).replace('"Name"', '"Full name"')) as BundleV2['form']
    expect(validateBundle(anchored)).toMatchObject({ ok: true })
    const misanchored = copy(anchored)
    misanchored.presentation.fields[0] = { field: 'name', anchor: { kind: 'column', column: 'tenant_id' }, label: 'Full name' }
    expect(validateBundle(misanchored)).toEqual({ ok: false, problems: ['presentation: /fields/0/anchor: name stands for column name, not column tenant_id'] })
    // A base formancy rejects is named as the base's problem, and nothing is applied to it.
    const unrenderable = copy(good()) as unknown as { base: { specVersion: string } }
    unrenderable.base.specVersion = '99'
    const refused = validateBundle(unrenderable)
    expect(refused.ok ? [] : refused.problems).toEqual([expect.stringMatching(/^base: /)])
    const unread = copy(good()) as unknown as { presentation: { version: number } }
    unread.presentation.version = 2
    expect(validateBundle(unread)).toEqual({ ok: false, problems: ['presentation: version must be 1'] })
  })

  // A list view (0105) is read by shape on every read, as the rest of a
  // presentation is: an empty list is refused, since no views is the
  // property left out. Its fit to the bindings is asked at write alone, so a
  // view a later release would no longer run -- a value its column can no
  // longer hold, written here as one it never could -- leaves the version
  // readable and served; it is only not offered. Watched failing with the
  // fit asked on read.
  test('list views are read by shape, and their fit is not asked on read', () => {
    const empty = { ...copy(good()), presentation: { ...EMPTY_PRESENTATION, views: [] } }
    expect(validateBundle(empty)).toEqual({ ok: false, problems: ['presentation: views: names none; leave it out'] })
    const misfit = {
      ...copy(good()),
      presentation: { ...EMPTY_PRESENTATION, views: [{ name: 'Seventh', filter: [{ field: 'id', op: 'equals' as const, value: 'seven' }], sort: [] }] },
    }
    expect(validateBundle(misfit).ok).toBe(true)
  })

  // A field moved to another generated section (0075) is recorded in the
  // presentation, and the check is the one above: the form is the base with
  // the presentation applied. Watched failing with that comparison taken out
  // of format2Problems. A reader that trusted the form's layout would serve a
  // move the presentation does not record, which the next regeneration
  // would undo without a word; one that ignored the move would refuse every
  // version that has one.
  test('a field moved to another section is served where the presentation puts it, and only there', () => {
    const stamped = good(snapshot((columns) => columns.push(column('stamp', 5, INT32, { generated: 'computed' }))))
    expect(stamped.base.layouts?.[0]?.nodes.map((node) => (node as { label: string }).label)).toEqual(['Employee', 'Record'])
    const grids = (form: FormSchema) =>
      (form.layouts?.[0]?.nodes ?? []).map(
        (node) => (node as unknown as { children: Array<{ children: Array<{ path: string }> }> }).children[0]?.children ?? [],
      )
    const movedForm = copy(stamped).form
    const [main, record] = grids(movedForm)
    record?.push(
      ...(main?.splice(
        main.findIndex((node) => node.path === 'name'),
        1,
      ) ?? []),
    )
    const moving = (section: { label: string; occurrence: number }, field = 'name'): BundleV2['presentation'] => ({
      version: 1,
      fields: [{ field, anchor: { kind: 'column', column: field }, section }],
      sections: [],
    })
    const RECORD = { label: 'Record', occurrence: 0 }

    const moved = { ...copy(stamped), presentation: moving(RECORD), form: movedForm }
    expect(validateBundle(moved)).toMatchObject({ ok: true })
    const mismatch = 'form: is not the base with its presentation applied; the form, the base or the presentation was edited'
    expect(validateBundle({ ...copy(stamped), presentation: moving(RECORD) })).toEqual({ ok: false, problems: [mismatch] })
    expect(validateBundle({ ...copy(stamped), form: movedForm })).toEqual({ ok: false, problems: [mismatch] })
    expect(validateBundle({ ...copy(moved), presentation: moving({ label: 'Audit', occurrence: 0 }) })).toEqual({
      ok: false,
      problems: ['presentation: /fields/0/section: the base has no section labelled "Audit" at occurrence 0'],
    })
    expect(validateBundle({ ...copy(stamped), presentation: moving({ label: 'Employee', occurrence: 0 }, 'stamp') })).toEqual({
      ok: false,
      problems: ['presentation: /fields/0/section: moving stamp leaves section "Record" with no field'],
    })
  })

  // A request for another connection would regenerate the form from another
  // database; one in a spelling the proposal route never produces says the
  // file was written by something other than this server.
  test('a generation request for another connection or form, or not in its normalised form, is refused', () => {
    const elsewhere = copy(good())
    elsewhere.generation.connection = 'crm'
    expect(validateBundle(elsewhere)).toEqual({ ok: false, problems: ['generation: names connection crm, and the bundle is bound to erp'] })
    const another = copy(good())
    another.generation.formId = 'staff'
    expect(validateBundle(another)).toEqual({ ok: false, problems: ['generation: names form staff, and the base is employee'] })
    const loose = copy(good()) as unknown as { generation: Record<string, unknown> }
    delete loose.generation['pinned']
    expect(validateBundle(loose)).toEqual({
      ok: false,
      problems: ['generation: is not in its normalised form (lookups and pinned as lists, versionColumn only when given, nothing else)'],
    })
    const extra = copy(good()) as unknown as { generation: Record<string, unknown> }
    extra.generation['note'] = 'hello'
    expect(validateBundle(extra)).toMatchObject({ ok: false })
    const malformed = copy(good()) as unknown as { generation: Record<string, unknown> }
    Object.assign(malformed.generation, { connection: 1, root: 'sales.employee', title: 7, versionColumn: 1 })
    expect(validateBundle(malformed)).toEqual({
      ok: false,
      problems: [
        'generation: connection must name a connection',
        'generation: root must be { schema, name }',
        'generation: title must be text',
        'generation: versionColumn must name a column',
      ],
    })
    const missing = copy(good()) as unknown as Record<string, unknown>
    delete missing['generation']
    expect(validateBundle(missing)).toEqual({ ok: false, problems: ['generation: a generation request is an object'] })
  })

  // The stored request is what a regeneration generates from, and the
  // regenerated draft is checked at publish against that same request, so a
  // request edited by hand would reach the next version with nobody told.
  // Nothing here asks the generator: each property is one the request alone
  // decides, so a later release cannot make a stored version fail it.
  describe('a generation request that does not say what its base and bindings say is refused', () => {
    const ORDER_REQUEST: GenerationRequest = {
      connection: 'erp',
      root: { schema: 'sales', name: 'order' },
      formId: 'order',
      title: 'Order',
      lookups: [{ foreignKey: 'fk_order_employee', display: ['name'] }],
      pinned: [],
      versionColumn: 'revision',
    }
    /** An order table with a lookup to employee and an application-maintained version column. */
    function ordered(request: GenerationRequest = ORDER_REQUEST): BundleV2 {
      const { fingerprint: _fingerprint, ...employee } = snapshot()
      const taken = createSnapshot({
        ...employee,
        objects: [
          ...employee.objects,
          {
            ref: { schema: 'sales', name: 'order' },
            kind: 'table',
            comment: null,
            columns: [column('id', 1, INT32), column('employee_id', 2, INT32), column('tenant_id', 3, INT32), column('revision', 4, INT32)],
            primaryKey: { name: 'pk_order', columns: ['id'] },
            uniqueKeys: [],
            foreignKeys: [
              {
                name: 'fk_order_employee',
                columns: ['employee_id'],
                references: { table: { schema: 'sales', name: 'employee' }, columns: ['id'] },
                onUpdate: 'no-action',
                onDelete: 'no-action',
                enforced: true,
                validated: true,
              },
            ],
            checks: [],
            rowSecurity: 'none',
          },
        ],
      })
      const { form, bindings } = generateForm(taken, request)
      const policy: FormPolicy = { version: 1, operations: { read: ['clerk'], create: [], update: [] }, fields: {}, rowFilters: [], lookups: { employee: [] } }
      return copy({ format: 2, connection: 'erp', generation: request, base: form, presentation: EMPTY_PRESENTATION, form, bindings, policy, snapshot: taken })
    }
    const refused = (bundle: BundleV2) => {
      const result = validateBundle(bundle)
      return result.ok ? [] : result.problems
    }

    // The baseline the cases below break one property of.
    test('accepts the request its base and bindings were generated from', () => {
      expect(refused(ordered())).toEqual([])
    })

    // A retitled request would retitle the next version, unasked.
    test('a title the base does not have', () => {
      const bundle = ordered()
      bundle.generation.title = 'Payroll'
      expect(refused(bundle)).toEqual(['generation: is titled "Payroll", and the base "Order"'])
    })

    // A request over another table would regenerate the form over it, while
    // drift kept comparing the table the bindings name.
    test('a root the bindings do not name', () => {
      const bundle = ordered()
      bundle.generation.root = { schema: 'sales', name: 'employee' }
      expect(refused(bundle)).toEqual(['generation: names root sales.employee, and the bindings sales.order'])
    })

    // A confirmed version column is an administrator's word that every
    // writer increments it; one added or taken away by hand would give the
    // next version a concurrency strategy nobody confirmed, or take one away.
    test('a version column the bindings do not confirm, or one they confirm that the request does not give', () => {
      const other = ordered()
      other.generation.versionColumn = 'tenant_id'
      expect(refused(other)).toEqual(['generation: confirms version column tenant_id, and the bindings use revision'])
      const unconfirmed = ordered()
      delete unconfirmed.generation.versionColumn
      expect(refused(unconfirmed)).toEqual(['generation: confirms no version column, and the bindings use revision as a confirmed one'])
      // Confirmed by hand where the bindings use none: the next version would update with a strategy nobody confirmed.
      const { versionColumn: _confirmed, ...unasked } = ORDER_REQUEST
      const inferred = ordered(unasked)
      expect(inferred.bindings.concurrency).toBeNull()
      inferred.generation.versionColumn = 'revision'
      expect(refused(inferred)).toEqual(['generation: confirms version column revision, and the bindings use none'])
      // A rowversion is used whatever the request confirms, so a request that confirms a column beside one is what the generator was given.
      const beside = good()
      beside.generation = { ...beside.generation, versionColumn: 'tenant_id' }
      expect(refused(beside)).toEqual([])
      // An unreadable rowversion leaves none, and still sets the request's column aside.
      const unreadable = good(
        snapshot((columns) => {
          ;(columns[3] as ColumnMeta).access = { select: false, insert: false, update: false }
        }),
      )
      unreadable.generation = { ...unreadable.generation, versionColumn: 'tenant_id' }
      unreadable.policy.operations.update = []
      expect(unreadable.bindings.concurrency).toBeNull()
      expect(refused(unreadable)).toEqual([])
    })

    // A pin says the column is written from the trusted context and never
    // from the form; a pin added by hand over a field the form writes would
    // turn that field read-only at the next regeneration, unasked.
    test('a pinned column whose field the form writes', () => {
      const bundle = ordered()
      bundle.generation.pinned = ['tenant_id']
      expect(refused(bundle)).toEqual(['generation: pins tenant_id, and its field tenant_id is written by the form'])
    })

    // Lookups are the request's own choice: one added, dropped or shown by
    // other columns by hand would change the next version's fields.
    test('a lookup the bindings do not have, or one they have that the request does not choose', () => {
      const shown = ordered()
      shown.generation.lookups = [{ foreignKey: 'fk_order_employee', display: ['tenant_id'] }]
      expect(refused(shown)).toEqual([
        'generation: chooses a lookup over fk_order_employee showing tenant_id, which the bindings do not have',
        'generation: the bindings have a lookup over fk_order_employee showing name, which it does not choose',
      ])
      const dropped = ordered()
      dropped.generation.lookups = []
      expect(refused(dropped)).toEqual(['generation: the bindings have a lookup over fk_order_employee showing name, which it does not choose'])
    })

    // A section is part of the choice (0109): one marked by hand would show
    // the next version's rows under their parent as one form, and one taken
    // away would put them back in a grid, unasked. Watched failing with the
    // section left out of the comparison.
    test('a section the bindings do not have, or one they have that the request does not mark', () => {
      const marked = ordered()
      marked.generation.lookups = [{ foreignKey: 'fk_order_employee', display: ['name'], section: { when: null } }]
      expect(refused(marked)).toEqual([
        'generation: chooses a lookup over fk_order_employee showing name as a section, which the bindings do not have',
        'generation: the bindings have a lookup over fk_order_employee showing name, which it does not choose',
      ])
      const unmarked = ordered()
      const lookup = unmarked.bindings.fields.find((binding) => binding.kind === 'lookup') as Extract<FormBindings['fields'][number], { kind: 'lookup' }>
      lookup.section = { when: { column: 'tenant_id', type: INT32, value: '1' } }
      expect(refused(unmarked)).toEqual([
        'generation: chooses a lookup over fk_order_employee showing name, which the bindings do not have',
        'generation: the bindings have a lookup over fk_order_employee showing name as a section, which it does not choose',
      ])
    })

    // A chain of versions is the request's too (0113): one named by hand in
    // the bindings would end and start versions the request never asked
    // for, and one taken from them would offer delete again. Watched failing
    // with the chain left out of the comparison.
    test('a chain the bindings do not have, or one they have that the request does not name', () => {
      const named = ordered()
      named.generation.validity = { from: 'order_date', to: 'shipped_on' }
      expect(refused(named)).toEqual(['generation: names versions from order_date to shipped_on, and the bindings none'])
      const bound = ordered()
      bound.bindings.validity = { from: 'order_date', to: 'shipped_on', key: ['tenant_id'] }
      expect(refused(bound)).toEqual(['generation: names versions none, and the bindings from order_date to shipped_on'])
      for (const validity of [{}, { from: 'a' }, { from: 'a', to: 1 }, { from: 'a', to: 'b', key: [] }]) {
        const odd = ordered() as unknown as { generation: Record<string, unknown> }
        odd.generation['validity'] = validity
        expect(refused(odd as unknown as BundleV2), JSON.stringify(validity)).toEqual(['generation: validity must be { from, to }, two columns'])
      }
    })

    // The stamps are the request's too (0153): one named by hand in the
    // bindings would have the server write who or when into a column no
    // administrator confirmed, and one taken from them would let the next
    // version's person type who created a record. Read as strictly as the
    // rest, and in any order the request gives them. Watched failing with
    // the stamps left out of the comparison, and with `stamps` not read:
    // the reading dropped it, and the stored request was refused as not
    // normalised.
    test('stamps the bindings do not have, or ones they have that the request does not name', () => {
      const stamped = ordered()
      stamped.generation.stamps = [{ column: 'employee_id', value: { kind: 'time' }, on: 'create' }]
      expect(refused(stamped)).toEqual(['generation: names stamps the bindings do not have as it names them'])
      const bound = ordered()
      bound.bindings.stamps = [{ column: 'tenant_id', value: { kind: 'actor' }, on: 'create', type: INT32 }]
      expect(refused(bound)).toContainEqual('generation: names stamps the bindings do not have as it names them')
      for (const stamps of [
        {},
        [{ column: 'a' }],
        [{ column: 'a', value: { kind: 'actor' }, on: 'never' }],
        [{ column: 'a', value: { kind: 'who' }, on: 'create' }],
      ]) {
        const odd = ordered() as unknown as { generation: Record<string, unknown> }
        odd.generation['stamps'] = stamps
        expect(refused(odd as unknown as BundleV2), JSON.stringify(stamps)).toEqual([
          "generation: stamps must be a list of { column, value: { kind: 'actor' } | { kind: 'attribute', attribute } | { kind: 'time' }, on: 'create' | 'update' | 'both' }",
        ])
      }
    })

    // A stamp the generator cannot honour is no form at all: a column the
    // snapshot lacks, or of a type that cannot take what fills it, is
    // refused at publish in the generator's words. Watched failing with the
    // generator's stamp check taken out: both were generated and stored.
    test('a stamp the generator refuses', () => {
      const request: GenerationRequest = { ...ORDER_REQUEST, stamps: [{ column: 'made_by', value: { kind: 'actor' }, on: 'create' }] }
      const absent = ordered()
      absent.generation = request
      expect(generatedProblems(absent)).toEqual(['generation: order has no column made_by to stamp'])
      const unfit = ordered()
      unfit.generation = { ...ORDER_REQUEST, stamps: [{ column: 'tenant_id', value: { kind: 'actor' }, on: 'create' }] }
      expect(generatedProblems(unfit)).toEqual(['generation: tenant_id cannot be stamped: it is integer, and a person is stamped as text'])
    })

    // A section is read as strictly as the rest of a request: its condition
    // is a column and a value, both text, or null, and nothing else.
    test('a section of another shape', () => {
      for (const section of [
        {},
        { when: { column: 'kind' } },
        { when: { column: 'kind', value: 1 } },
        { when: null, note: 'x' },
        { when: { column: 'kind', value: 'a', and: 'b' } },
      ]) {
        const bundle = ordered() as unknown as { generation: { lookups: Array<Record<string, unknown>> } }
        ;(bundle.generation.lookups[0] as Record<string, unknown>)['section'] = section
        expect(refused(bundle as unknown as BundleV2), JSON.stringify(section)).toEqual([
          'generation: lookups must be a list of { foreignKey, display: [columns], section?: { when: { column, value } | null }, together?: { min, max }, onlyWhere?: [{ column, value } | { column, empty: true }], narrowedBy?: [{ column, by }] }',
        ])
      }
    })
  })

  // A bundle whose base the generator would not write could carry anything
  // a person typed into it, such as a relaxed maxLength, as if the database
  // had said so. Checked at publish, against this server's generator; never
  // on read, where a later generator would make every stored version
  // "corrupt".
  test("generatedProblems names a base or bindings that are not the generator's", () => {
    expect(generatedProblems(good())).toEqual([])
    const forged = copy(good())
    for (const form of [forged.base, forged.form]) {
      const named = form.model.fields.find((field) => field.key === 'name')
      if (named !== undefined) named.maxLength = 4000
    }
    expect(validateBundle(forged)).toMatchObject({ ok: true })
    expect(generatedProblems(forged)).toEqual(['base: is not what this server generates from the stored snapshot and generation request'])
    const bound = copy(good())
    const binding = bound.bindings.fields.find((entry) => entry.field === 'name')
    if (binding !== undefined) binding.nullable = true
    expect(generatedProblems(bound)).toEqual(['bindings: are not what this server generates from the stored snapshot and generation request'])
    const unknown = copy(good())
    unknown.generation.root = { schema: 'sales', name: 'nope' }
    expect(generatedProblems(unknown)).toEqual(['generation: sales.nope is not in the snapshot'])
  })

  // The regeneration route reports policy problems against the new bindings
  // with this function, and the publish check uses it too, so a policy the
  // one reports clean the other can never refuse.
  test('policyProblems is what validateBundle reports about a policy', () => {
    const loose = copy(good())
    loose.policy.fields['ghost'] = { read: ['clerk'], write: [] }
    loose.policy.rowFilters = [
      { column: 'tenant_id', attribute: 'tenant' },
      { column: 'region', attribute: 'tenant' },
    ]
    const reported = validateBundle(loose)
    expect(reported.ok).toBe(false)
    expect(reported.ok ? [] : reported.problems).toEqual(policyProblems(loose.snapshot, loose.bindings, loose.policy))
    expect(policyProblems(loose.snapshot, loose.bindings, loose.policy)).toContainEqual('policy: fields.ghost: the form has no field ghost')
  })
})

/*
 * A child saved with its record and a parent with a touch column (0155), as
 * the bundle check holds them on publish and on every read, and the publish
 * gate holds one batch's parameters on SQL Server.
 */
describe('a lookup saved with its record, and a touch column (0155)', () => {
  const ROWVERSION: NormalizedType = { kind: 'rowversion' }
  const NOTE: NormalizedType = { kind: 'text', maxLength: 200, lengthUnit: 'utf16-code-units', fixedLength: false }
  const sales = (name: string) => ({ schema: 'sales', name })
  const inbound = (table: string, name: string, columns: string[]) => ({
    table: sales(table),
    name,
    columns,
    referencedColumns: ['id'],
    onDelete: 'no-action' as const,
    onUpdate: 'no-action' as const,
    enforced: true,
  })
  const key = (name: string, columns: string[], target: string) => ({
    name,
    columns,
    references: { table: sales(target), columns: ['id'] },
    onUpdate: 'no-action' as const,
    onDelete: 'no-action' as const,
    enforced: true,
    validated: true,
  })
  const object = (name: string, columns: ColumnMeta[], extra: Partial<ObjectMeta> = {}): ObjectMeta => ({
    ref: sales(name),
    kind: 'table',
    comment: null,
    columns,
    primaryKey: { name: `pk_${name}`, columns: ['id'] },
    uniqueKeys: [],
    foreignKeys: [],
    checks: [],
    rowSecurity: 'none',
    access: { delete: true },
    referencedBy: [],
    ...extra,
  })
  /** An order; its lines, with a tenant of their own and a product; a product of a tenant; and a child of sixty numbers, whose rows bind more than one batch holds. */
  function saved(edit: (objects: ObjectMeta[]) => void = () => {}): MetadataSnapshot {
    const wide = Array.from({ length: 60 }, (_, index) => column(`n${String(index + 1)}`, index + 3, INT32))
    const objects = [
      object(
        'order',
        [
          column('id', 1, INT32, { generated: 'identity-always' }),
          column('tenant_id', 2, INT32),
          column('notes', 3, NOTE, { nullable: true }),
          column('row_version', 4, ROWVERSION, { generated: 'rowversion' }),
        ],
        { referencedBy: [inbound('order_line', 'fk_line_order', ['order_id']), inbound('wide', 'fk_wide_order', ['order_id'])] },
      ),
      object('product', [column('id', 1, INT32), column('tenant_id', 2, INT32), column('name', 3, NOTE)], {
        referencedBy: [inbound('order_line', 'fk_line_product', ['product_id'])],
      }),
      object(
        'order_line',
        [
          column('order_id', 1, INT32),
          column('line_no', 2, INT32),
          column('tenant_id', 3, INT32),
          column('product_id', 4, INT32, { nullable: true }),
          column('row_version', 5, ROWVERSION, { generated: 'rowversion' }),
        ],
        {
          primaryKey: { name: 'pk_order_line', columns: ['order_id', 'line_no'] },
          foreignKeys: [key('fk_line_order', ['order_id'], 'order'), key('fk_line_product', ['product_id'], 'product')],
        },
      ),
      object('wide', [column('id', 1, INT32, { generated: 'identity-always' }), column('order_id', 2, INT32), ...wide], {
        foreignKeys: [key('fk_wide_order', ['order_id'], 'order')],
      }),
    ]
    edit(objects)
    return createSnapshot({ kind: 'sqlserver', serverVersion: '16.0', account: { user: 'dbo', login: 'sa' }, scope: { schemas: ['sales'] }, gaps: [], objects })
  }
  const TENANT = [{ column: 'tenant_id', attribute: 'tenant' }]
  const RW = { read: ['clerk'], write: ['clerk'] }
  const ORDERS: GenerationRequest = {
    connection: 'erp',
    root: sales('order'),
    formId: 'order',
    title: 'Order',
    lookups: [],
    pinned: ['tenant_id'],
    touchColumn: 'notes',
  }
  const LINES: GenerationRequest = {
    connection: 'erp',
    root: sales('order_line'),
    formId: 'order-line',
    title: 'Order line',
    lookups: [
      { foreignKey: 'fk_line_order', display: ['notes'], together: { min: 1, max: 3 } },
      { foreignKey: 'fk_line_product', display: ['name'] },
    ],
    pinned: [],
  }
  const wideRequest = (max: number): GenerationRequest => ({
    connection: 'erp',
    root: sales('wide'),
    formId: 'wide',
    title: 'Wide',
    lookups: [{ foreignKey: 'fk_wide_order', display: ['notes'], together: { min: 0, max } }],
    pinned: [],
  })
  const ORDER_POLICY: FormPolicy = {
    version: 1,
    operations: { read: ['clerk'], create: ['clerk'], update: ['clerk'] },
    fields: { id: { read: ['clerk'], write: [] }, tenant_id: { read: ['clerk'], write: [] }, notes: RW },
    rowFilters: TENANT,
    lookups: {},
  }
  const LINE_POLICY: FormPolicy = {
    version: 1,
    operations: { read: ['clerk'], create: ['clerk'], update: ['clerk'] },
    fields: { order: RW, line_no: RW, tenant_id: RW, product: RW },
    rowFilters: [],
    lookups: { order: TENANT, product: TENANT },
    through: ['order'],
  }
  const WIDE_POLICY: FormPolicy = {
    version: 1,
    operations: { read: ['clerk'], create: ['clerk'], update: [] },
    fields: Object.fromEntries([['order', RW], ...Array.from({ length: 60 }, (_, index) => [`n${String(index + 1)}`, RW])]),
    rowFilters: [],
    lookups: { order: TENANT },
    through: ['order'],
  }
  function bundle(request: GenerationRequest, policy: FormPolicy, source: MetadataSnapshot = saved()): BundleV2 {
    const { form, bindings } = generateForm(source, request)
    return { format: 2, connection: 'erp', generation: request, base: form, presentation: EMPTY_PRESENTATION, form, bindings, policy, snapshot: source }
  }
  const problemsOf = (document: unknown): string[] => {
    const checked = validateBundle(document)
    return checked.ok ? [] : checked.problems
  }

  // The baseline: what the generator writes for a together child and a
  // touched parent validates and is stored. A check that refused these
  // would refuse every publish of a saved-with-its-record form.
  test('a together child and a touched parent, as generated, validate and are stored', () => {
    for (const document of [bundle(ORDERS, ORDER_POLICY), bundle(LINES, LINE_POLICY)]) {
      expect(problemsOf(document)).toEqual([])
      expect(storable(document, document.form.id, () => true)).toMatchObject({ ok: true })
    }
  })

  // The request alone declares a together lookup and a touch column, and a
  // regeneration reads it there: bindings that carry either otherwise than
  // the request says would reach the next version unannounced, or save rows
  // with a record nobody chose. Watched failing with `together` left out of
  // a lookup choice's comparison, and with the touch column left out of
  // the concurrency's.
  test('a request and bindings that disagree about together or the touch column are refused', () => {
    const unchosen = copy(bundle(LINES, LINE_POLICY))
    delete unchosen.generation.lookups[0]?.together
    expect(problemsOf(unchosen)).toEqual([
      'generation: chooses a lookup over fk_line_order showing notes, which the bindings do not have',
      'generation: the bindings have a lookup over fk_line_order showing notes saved with its record, 1 to 3, which it does not choose',
    ])
    const rebound = copy(bundle(LINES, LINE_POLICY))
    ;(rebound.generation.lookups[0] as { together: { min: number; max: number } }).together = { min: 1, max: 2 }
    expect(problemsOf(rebound)).toContainEqual(
      'generation: chooses a lookup over fk_line_order showing notes saved with its record, 1 to 2, which the bindings do not have',
    )
    const untouched = copy(bundle(ORDERS, ORDER_POLICY))
    delete untouched.generation.touchColumn
    expect(problemsOf(untouched)).toEqual(['generation: confirms touch column none, and the bindings touch notes'])
    const { touchColumn: _touch, ...plain } = ORDERS
    const touched = copy(bundle(plain, ORDER_POLICY))
    touched.generation.touchColumn = 'notes'
    expect(problemsOf(touched)).toEqual(['generation: confirms touch column notes, and the bindings touch none'])
  })

  // What a save would count or touch wrongly is refused on every read: a
  // child's read filter beyond the key it is saved with, or a through by
  // another field, would let a person read some of a record's rows and not
  // others; row security would hide rows from every count; a touch column
  // in a key or one a row filter pins would make a guarding trigger refuse
  // every save of rows. Watched failing with `togetherProblems` left out of
  // `policyProblems`: each was served.
  test('a read filter beyond the together key, a through by another field, row security, and a touch column in a key or a filter are refused', () => {
    expect(problemsOf(bundle(LINES, { ...LINE_POLICY, rowFilters: TENANT }))).toContainEqual(
      "policy: rowFilters: tenant_id is outside order's foreign key, and order is saved with its record: a person could read some of a record's rows and not others, and its bound would count rows they do not see",
    )
    expect(problemsOf(bundle(LINES, { ...LINE_POLICY, through: ['order', 'product'] }))).toEqual([
      "policy: through: product scopes the rows by another field than order, which is saved with its record: a person could read some of a record's rows and not others",
    ])
    const hidden = copy(bundle(LINES, LINE_POLICY))
    hidden.snapshot = saved((objects) => {
      ;(objects.find((entry) => entry.ref.name === 'order_line') as ObjectMeta).rowSecurity = 'applies'
    })
    hidden.bindings.snapshotFingerprint = hidden.snapshot.fingerprint
    expect(problemsOf(hidden)).toContainEqual('bindings: order is saved with its record, and row security on the table would hide rows from every count')
    const keyed = copy(bundle(ORDERS, ORDER_POLICY))
    keyed.generation.touchColumn = 'id'
    if (keyed.bindings.concurrency !== null) keyed.bindings.concurrency.touch = 'id'
    expect(problemsOf(keyed)).toEqual(['bindings: the touch column id is in a key or a foreign key'])
    expect(problemsOf(bundle(ORDERS, { ...ORDER_POLICY, rowFilters: [...TENANT, { column: 'notes', attribute: 'tenant' }] }))).toContainEqual(
      "policy: rowFilters: notes is the touch column, which every save of this form's rows alone sets to itself; a row filter cannot pin it",
    )
  })

  // On SQL Server a save is one batch of at most 2,100 parameters, so a
  // child whose `max` rows alone would bind more is refused at publish --
  // and only there: what the batch binds is this release's prediction, and
  // a version stored is still served, its saves refused by the menu and
  // the adapter instead. Watched failing with the publish gate not asking
  // `togetherBatchProblem`: the wide child was stored.
  test('a max past one batch is refused at publish, and still served once stored', () => {
    const document = bundle(wideRequest(40), WIDE_POLICY)
    expect(problemsOf(document)).toEqual([])
    const refused = storable(document, 'wide', () => true)
    expect(refused).toMatchObject({ ok: false, refusal: { code: 'invalid-bundle' } })
    expect(refused.ok ? [] : refused.refusal.extra?.['problems']).toEqual([
      expect.stringMatching(
        /^bindings: order is saved with its record up to 40 rows, and one change of a row binds up to \d+ parameters on SQL Server, past the 2100 one batch holds; a max of \d+ or less fits$/,
      ),
    ])
    const fits = Number(/a max of (\d+) or less fits/.exec(String((refused.ok ? [] : (refused.refusal.extra?.['problems'] as string[]))[0]))?.[1])
    expect(storable(bundle(wideRequest(fits), WIDE_POLICY), 'wide', () => true)).toMatchObject({ ok: true })
    expect(storable(bundle(wideRequest(fits + 1), WIDE_POLICY), 'wide', () => true)).toMatchObject({ ok: false })
  })

  // Format 1 keeps no generation request, where a together lookup and a
  // touch column are declared and compared: one carrying either is refused,
  // not served unchecked. Watched failing with format 1 read as before:
  // both validated.
  test('together or a touch column in format 1 is refused', () => {
    for (const { generation: _generation, base: _base, presentation: _presentation, ...parts } of [bundle(LINES, LINE_POLICY), bundle(ORDERS, ORDER_POLICY)]) {
      expect(problemsOf({ ...parts, format: 1 })).toContainEqual(
        'format 1 keeps no generation request, which is where a lookup saved with its record and a touch column are declared (0155): publish format 2',
      )
    }
  })

  // Bounds edited by hand, in the request and the bindings alike, so the
  // two agree: read again as whole numbers within what a save holds, so no
  // edit carries anything else towards a statement. Watched failing with
  // the request's bounds read without `boundsProblem`: only the bindings'
  // were refused.
  test('a hand-edited bound is refused on read', () => {
    const edited = copy(bundle(LINES, LINE_POLICY))
    ;(edited.generation.lookups[0] as { together: unknown }).together = { min: 0, max: 1000 }
    ;(edited.bindings.fields.find((entry) => entry.field === 'order') as { together: unknown }).together = { min: 0, max: 1000 }
    expect(problemsOf(edited)).toEqual(
      expect.arrayContaining([
        "generation: lookups: fk_line_order is saved with its record, and its max is above 49, one row less than a list's page",
        "bindings: order is saved with its record, and its max is above 49, one row less than a list's page",
      ]),
    )
    const fraction = copy(bundle(LINES, LINE_POLICY))
    ;(fraction.generation.lookups[0] as { together: unknown }).together = { min: 1, max: 2.5 }
    expect(problemsOf(fraction)).toContainEqual('generation: lookups: fk_line_order is saved with its record, and its bounds are not whole numbers')
  })
})
