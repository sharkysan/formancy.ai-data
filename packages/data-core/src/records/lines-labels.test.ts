import { describe, expect, test } from 'vitest'
import type { LabelMatch } from '../lookup/types.js'
import { lineAnswers, linesColumns } from './lines.js'
import type { LinesColumn } from './lines.js'
import { labelledFields, lineLabelErrors, linesLabels, withLabelErrors } from './lines-labels.js'
import type { LinesLabelled } from './lines-labels.js'
import { planCreate } from './plan.js'
import type { PlanRefusal } from './plan-types.js'
import { CLERK, described, ORDER_POLICY, orderForm, PG } from './test-support.js'
import { english } from '../test-english.js'

/*
 * A file's lookup column of labels (0184): where no column holds the
 * lookup's key, its labels fill it -- each cell the token of the one
 * option bearing it, as the lookup port's `byLabel` answered for the page
 * -- and a label naming none or several refuses its line, in a create's
 * words, with every other error of the line. What the port answers is
 * lookup/labels.test.ts's, and the adapters' on both engines.
 */

const ORDER = orderForm(PG)
const ACME = 'k1:1,1001'
const BOSS = 'k1:7'

function columnsOf(headers: string[]): LinesColumn[] {
  const read = linesColumns(PG, ORDER.form, ORDER.bindings, ORDER_POLICY, CLERK, headers)
  if (!read.ok) throw new Error(`expected the columns, got ${read.code}: ${read.message}`)
  return read.columns
}

/** A file of orders that names its customer and its employee by their labels alone. */
const LABELS = columnsOf(['Customer', 'Order date', 'Amount', 'Employee'])
/** What the port answered for the page, by field. */
const LABELLED: LinesLabelled = new Map<string, LabelMatch[]>([
  [
    'customer',
    [
      { label: 'Acme AG', found: 'one', token: ACME },
      { label: 'Nobody AG', found: 'none' },
      { label: 'Twin AG', found: 'several' },
      { label: 'AG', found: 'too-many' },
    ],
  ],
  [
    'employee',
    [
      { label: 'Boss', found: 'one', token: BOSS },
      { label: 'Ghost', found: 'none' },
    ],
  ],
])

describe('a lookup’s column of labels', () => {
  // The owner's rule: a label column fills its lookup where no column
  // holds the lookup's key, and the key's column, where present, still
  // wins -- the label beside it is said, as before, and never read.
  // Watched failing with every label column said as one beside a key: the
  // file refused `file-columns` for want of a customer.
  test('is written where no column holds the lookup’s key, and said beside the key’s column, which wins', () => {
    expect(LABELS.map((column) => (column.written ? `${column.target.field} ${column.target.holds}` : column.reason))).toEqual([
      'customer label',
      'order_date value',
      'amount value',
      'employee label',
    ])
    expect(labelledFields(LABELS)).toEqual(['customer', 'employee'])

    const keyed = columnsOf(['Customer', 'Customer (key)', 'Order date', 'Amount', 'Employee'])
    expect(keyed.map((column) => (column.written ? `${column.target.field} ${column.target.holds}` : column.reason))).toEqual([
      'label',
      'customer key',
      'order_date value',
      'amount value',
      'employee label',
    ])
    expect(labelledFields(keyed)).toEqual(['employee'])
    // The key's cell is the answer; the label beside it is never asked about.
    expect(linesLabels(keyed, [['Nobody AG', ACME, '2026-12-12', '1.50', null]])).toEqual(new Map([['employee', []]]))
    expect(lineAnswers(ORDER.bindings, keyed, ['Nobody AG', ACME, '2026-12-12', '1.50', null], new Map([['employee', []]]))).toMatchObject({
      customer: ACME,
    })
  })

  // One statement per lookup field for the page asks each label once, in
  // the order met; a NULL cell is an empty lookup, never a label. Watched
  // failing with a NULL cell gathered: NULL asked as the customer's label.
  test('asks each field’s labels of the page once, in the order met, and never a NULL', () => {
    const lines = [
      ['Acme AG', '2026-12-12', '1.50', 'Boss'],
      ['Twin AG', '2026-12-12', '1.50', null],
      ['Acme AG', '2026-12-12', '1.50', null],
      [null, '2026-12-12', '1.50', 'Boss'],
    ]
    expect(linesLabels(LABELS, lines)).toEqual(
      new Map([
        ['customer', ['Acme AG', 'Twin AG']],
        ['employee', ['Boss']],
      ]),
    )
  })

  // A label one option bears is that option's token, the answer a
  // select holds, so the create's own codecs and plan take it as a
  // selection; NULL is null, an emptied select. A label naming none or
  // several writes nothing, and its line is refused by `lineLabelErrors`.
  // A label nobody looked up is a caller's mistake, thrown rather than
  // read as an empty lookup. Watched failing with the label handed on as
  // the token: the customer's answer was `Acme AG`, which no token is.
  test('fills the lookup with the token of the one option its label names, and nothing where it names none or several', () => {
    expect(lineAnswers(ORDER.bindings, LABELS, ['Acme AG', '2026-12-12', '1.50', null], LABELLED)).toEqual({
      customer: ACME,
      order_date: '2026-12-12',
      amount: '1.50',
      employee: null,
    })
    expect(lineAnswers(ORDER.bindings, LABELS, ['Twin AG', '2026-12-12', '1.50', 'Boss'], LABELLED)).toEqual({
      order_date: '2026-12-12',
      amount: '1.50',
      employee: BOSS,
    })
    expect(() => lineAnswers(ORDER.bindings, LABELS, ['Zeta AG', '2026-12-12', '1.50', null], LABELLED)).toThrow(/Zeta AG|not looked up/)
    expect(() => lineAnswers(ORDER.bindings, LABELS, ['Acme AG', '2026-12-12', '1.50', null])).toThrow(/not looked up/)

    const plan = planCreate(
      PG,
      ORDER.bindings,
      ORDER_POLICY,
      CLERK,
      lineAnswers(ORDER.bindings, LABELS, ['Acme AG', '2026-12-12', '1.50', 'Boss'], LABELLED),
      described(PG, ORDER.bindings),
    )
    if (!plan.ok) throw new Error(plan.message)
    expect(plan.memberships.map((check) => [check.field, check.tokens[0]])).toEqual([
      ['customer', ACME],
      ['employee', BOSS],
    ])
  })

  // None is refused as a token naming no option is, in its one sentence,
  // so a probe cannot tell another tenant's label from an invented one;
  // several, in words that say so and name the column that tells them
  // apart; too many, likewise. Watched failing with every label not found
  // said as not an option: `Twin AG` read as one no option bears.
  test('refuses a label naming none, several or too many, each in its own words', () => {
    const errorsOf = (customer: string | null) => lineLabelErrors(ORDER.form, LABELS, [customer, '2026-12-12', '1.50', null], LABELLED)
    expect(errorsOf('Acme AG')).toEqual([])
    expect(errorsOf(null)).toEqual([])
    expect(errorsOf('Nobody AG')).toEqual([{ field: 'customer', code: 'not-an-option', message: 'This is not one of the options this form offers.' }])
    expect(english(errorsOf('Twin AG'))).toEqual([
      {
        field: 'customer',
        code: 'several-options',
        message: 'More than one option is labelled so: a “Customer (key)” column says which one is meant.',
      },
    ])
    expect(english(errorsOf('AG'))).toEqual([
      {
        field: 'customer',
        code: 'too-many-options',
        message: 'Too many options are labelled much like this to tell which one bears it: a “Customer (key)” column says which one is meant.',
      },
    ])
  })

  // A line's every error at once, as a create answers every field's: the
  // label's beside the codecs', in the form's order, and never a
  // `required` for the lookup its label left empty. A line the plan
  // refuses otherwise -- a move, a stamp -- keeps that refusal, as a
  // create's is answered before its selections are checked. Watched
  // failing with the labels' errors put first: the employee's came before
  // the amount's, which the form puts first; and with the plan's errors
  // all kept: the customer was said required as well as not an option.
  test('refuses the line with every error at once, the label’s in its field’s place', () => {
    const after = ['Acme AG', '2026-12-12', 'abc', 'Ghost']
    const late = planCreate(PG, ORDER.bindings, ORDER_POLICY, CLERK, lineAnswers(ORDER.bindings, LABELS, after, LABELLED), described(PG, ORDER.bindings))
    const placed = withLabelErrors(ORDER.bindings, late, lineLabelErrors(ORDER.form, LABELS, after, LABELLED))
    expect(placed.ok ? [] : 'fieldErrors' in placed ? placed.fieldErrors.map((error) => `${error.field} ${error.code}`) : placed.code).toEqual([
      'amount not-a-decimal',
      'employee not-an-option',
    ])

    const cells = ['Nobody AG', '2026-12-12', 'abc', 'Boss']
    const plan = planCreate(PG, ORDER.bindings, ORDER_POLICY, CLERK, lineAnswers(ORDER.bindings, LABELS, cells, LABELLED), described(PG, ORDER.bindings))
    expect(plan.ok ? [] : 'fieldErrors' in plan ? plan.fieldErrors.map((error) => `${error.field} ${error.code}`) : plan.code).toEqual([
      'customer required',
      'amount not-a-decimal',
    ])
    const refused = withLabelErrors(ORDER.bindings, plan, lineLabelErrors(ORDER.form, LABELS, cells, LABELLED))
    expect(refused.ok ? [] : 'fieldErrors' in refused ? refused.fieldErrors.map((error) => `${error.field} ${error.code}`) : refused.code).toEqual([
      'customer not-an-option',
      'amount not-a-decimal',
    ])

    const otherwise = ['Twin AG', '2026-12-12', '1.50', 'Boss']
    const planned = planCreate(PG, ORDER.bindings, ORDER_POLICY, CLERK, lineAnswers(ORDER.bindings, LABELS, otherwise, LABELLED), described(PG, ORDER.bindings))
    const several = withLabelErrors(ORDER.bindings, planned, lineLabelErrors(ORDER.form, LABELS, otherwise, LABELLED))
    expect(several).toMatchObject({ ok: false, code: 'invalid-values', fieldErrors: [{ field: 'customer', code: 'several-options' }] })

    const moved: PlanRefusal = { ok: false, code: 'transition-denied', message: 'no move' }
    expect(withLabelErrors(ORDER.bindings, moved, lineLabelErrors(ORDER.form, LABELS, otherwise, LABELLED))).toBe(moved)
    expect(withLabelErrors(ORDER.bindings, planned, [])).toBe(planned)
  })
})
