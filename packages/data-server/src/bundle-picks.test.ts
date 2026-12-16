import { createSnapshot, EMPTY_PRESENTATION, generateForm } from '@formancy/data-core'
import type { ColumnMeta, FormPolicy, GenerationRequest, MetadataSnapshot, NormalizedType } from '@formancy/data-core'
import { describe, expect, test } from 'vitest'
import type { BundleV2 } from './bundle.js'
import { validateBundle } from './bundle.js'
import { storable } from './publishing.js'

/*
 * A lookup that offers only the rows its condition admits (0189), as the
 * bundle check holds it: the request alone declares the condition, the
 * bindings carry it typed from the snapshot, and the two agree on every
 * read, so a condition edited into one of them alone -- one a person would
 * pick under, or one taken out to offer every row -- is never served.
 */

const INT32: NormalizedType = { kind: 'integer', min: '-2147483648', max: '2147483647' }
const NAME: NormalizedType = { kind: 'text', maxLength: 200, lengthUnit: 'utf16-code-units', fixedLength: false }
const sales = (name: string) => ({ schema: 'sales', name })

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

/** An order of a customer, who is active or not and may have left on a day. */
function snapshot(): MetadataSnapshot {
  const table = { kind: 'table' as const, comment: null, uniqueKeys: [], checks: [], rowSecurity: 'none' as const, access: { delete: true } }
  return createSnapshot({
    kind: 'postgres',
    serverVersion: '17.0',
    account: { user: 'owner', login: 'owner' },
    scope: { schemas: ['sales'] },
    gaps: [],
    objects: [
      {
        ...table,
        ref: sales('customer'),
        columns: [
          column('id', 1, INT32),
          column('tenant_id', 2, INT32),
          column('name', 3, NAME),
          column('active', 4, { kind: 'boolean' }),
          column('left_on', 5, { kind: 'date' }, { nullable: true }),
        ],
        primaryKey: { name: 'pk_customer', columns: ['id'] },
        foreignKeys: [],
        referencedBy: [
          {
            table: sales('order'),
            name: 'fk_order_customer',
            columns: ['customer_id'],
            referencedColumns: ['id'],
            onDelete: 'no-action',
            onUpdate: 'no-action',
            enforced: true,
          },
        ],
      },
      {
        ...table,
        ref: sales('order'),
        columns: [column('id', 1, INT32, { generated: 'identity-always' }), column('tenant_id', 2, INT32), column('customer_id', 3, INT32)],
        primaryKey: { name: 'pk_order', columns: ['id'] },
        foreignKeys: [
          {
            name: 'fk_order_customer',
            columns: ['customer_id'],
            references: { table: sales('customer'), columns: ['id'] },
            onUpdate: 'no-action',
            onDelete: 'no-action',
            enforced: true,
            validated: true,
          },
        ],
        referencedBy: [],
      },
    ],
  })
}

const REQUEST: GenerationRequest = {
  connection: 'erp',
  root: sales('order'),
  formId: 'order',
  title: 'Order',
  lookups: [
    {
      foreignKey: 'fk_order_customer',
      display: ['name'],
      onlyWhere: [
        { column: 'active', value: 'true' },
        { column: 'left_on', empty: true },
      ],
    },
  ],
  pinned: ['tenant_id'],
}

const POLICY: FormPolicy = {
  version: 1,
  operations: { read: ['clerk'], create: ['clerk'], update: [] },
  fields: { id: { read: ['clerk'], write: [] }, tenant_id: { read: ['clerk'], write: [] }, customer: { read: ['clerk'], write: ['clerk'] } },
  rowFilters: [{ column: 'tenant_id', attribute: 'tenant' }],
  lookups: { customer: [{ column: 'tenant_id', attribute: 'tenant' }] },
}

function bundle(request: GenerationRequest = REQUEST): BundleV2 {
  const taken = snapshot()
  const { form, bindings } = generateForm(taken, request)
  return { format: 2, connection: 'erp', generation: request, base: form, presentation: EMPTY_PRESENTATION, form, bindings, policy: POLICY, snapshot: taken }
}

const copy = (document: BundleV2): BundleV2 => JSON.parse(JSON.stringify(document)) as BundleV2

const problemsOf = (document: unknown): string[] => {
  const checked = validateBundle(document)
  return checked.ok ? [] : checked.problems
}

/** The customer lookup's binding in a copy, to edit as a hand on the store would. */
function boundConditions(document: BundleV2): Array<Record<string, unknown>> {
  const found = document.bindings.fields.find((binding) => binding.field === 'customer') as { onlyWhere: Array<Record<string, unknown>> }
  return found.onlyWhere
}

describe('a lookup that offers only the rows its condition admits (0189)', () => {
  // The baseline: what the generator writes validates and is stored. A
  // check that refused it would refuse every publish of such a lookup.
  test('as generated, validates and is stored', () => {
    const document = bundle()
    expect(problemsOf(document)).toEqual([])
    expect(storable(document, 'order', () => true)).toMatchObject({ ok: true })
  })

  // The request alone declares the condition, and a regeneration reads it
  // there: bindings with another condition, or none, would let a person
  // pick under the edit until the next draft, unannounced. Watched failing
  // with the condition left out of a lookup choice's comparison: each of
  // these was served.
  test('a request and bindings that disagree about the condition are refused', () => {
    const unconditioned = copy(bundle())
    delete (unconditioned.generation.lookups[0] as { onlyWhere?: unknown }).onlyWhere
    expect(problemsOf(unconditioned)).toEqual([
      'generation: chooses a lookup over fk_order_customer showing name, which the bindings do not have',
      'generation: the bindings have a lookup over fk_order_customer showing name, offering only the rows whose active is “true” and whose left_on is empty, which it does not choose',
    ])

    const widened = copy(bundle())
    boundConditions(widened).splice(0, 1)
    expect(problemsOf(widened)).toContainEqual(
      'generation: chooses a lookup over fk_order_customer showing name, offering only the rows whose active is “true” and whose left_on is empty, which the bindings do not have',
    )

    const revalued = copy(bundle())
    ;(boundConditions(revalued)[0] as { value: string }).value = 'false'
    expect(problemsOf(revalued)).toContainEqual(
      'generation: the bindings have a lookup over fk_order_customer showing name, offering only the rows whose active is “false” and whose left_on is empty, which it does not choose',
    )

    // An empty condition given a value too reads as neither: refused, never
    // read as the one or the other.
    const both = copy(bundle())
    ;(boundConditions(both)[1] as { value: string }).value = '2026-01-01'
    expect(problemsOf(both)).toContainEqual(expect.stringMatching(/^generation: the bindings have a lookup over fk_order_customer showing name, offering only/))
  })

  // A binding's condition that is not a list -- a hand edit's -- is
  // refused, not read as no condition, even where the request names none.
  // Watched failing with anything but a list read as no condition:
  // `"active"` was served beside a request that offers every row.
  test('a condition that is not a list is refused, not read as none', () => {
    const edited = copy(bundle())
    delete (edited.generation.lookups[0] as { onlyWhere?: unknown }).onlyWhere
    ;(edited.bindings.fields.find((binding) => binding.field === 'customer') as { onlyWhere: unknown }).onlyWhere = 'active'
    expect(problemsOf(edited)).toEqual([
      'generation: chooses a lookup over fk_order_customer showing name, which the bindings do not have',
      'generation: the bindings have a lookup over fk_order_customer showing name, offering only the rows whose "active", which it does not choose',
    ])
  })

  // Format 1 keeps no generation request, where a condition is declared
  // and compared: one carrying a condition is refused, not served with its
  // condition unchecked. Watched failing with format 1 read as before: it
  // validated.
  test('a condition in format 1 is refused', () => {
    const { generation: _generation, base: _base, presentation: _presentation, ...parts } = bundle()
    expect(problemsOf({ ...parts, format: 1 })).toContainEqual(
      "format 1 keeps no generation request, which is where a lookup's condition on the rows it offers is declared (0189): publish format 2",
    )
  })
})
