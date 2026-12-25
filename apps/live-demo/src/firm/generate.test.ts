import { describe, expect, test } from 'vitest'
import { generateFirm } from './generate.js'
import { firmProblems } from './invariants.js'
import type { FirmData } from './model.js'
import { checkDigit, FIRM, FIRM_SEED, invoiceCents, lineCents, netCents, referenceOf } from './model.js'
import { firmSql, renderFirmSql } from './render.js'

/** The building services firm of the live demo (0215): the same rows on every build, a firm's books in order, and rules that find one that is not. */
const firm = generateFirm()

describe('the firm', () => {
  // Rows that differ from build to build make every picture, every number a
  // page names and every report of a fault about some other data.
  test('is the same rows for one seed, and others for another', () => {
    expect(renderFirmSql(generateFirm(FIRM_SEED))).toBe(renderFirmSql(firm))
    expect(renderFirmSql(generateFirm(FIRM_SEED + 1))).not.toBe(renderFirmSql(firm))
  })

  // What the page shows is a trade of years: a table left empty, or a
  // tenth of the rows meant, would be a demo of little.
  test('is as large as it is meant to be, every table with rows', () => {
    const counts = Object.fromEntries(Object.entries(firm).map(([name, rows]) => [name, (rows as readonly unknown[]).length]))
    expect(Math.min(...Object.values(counts))).toBeGreaterThan(0)
    expect(counts).toMatchObject({ customers: FIRM.customers, orders: FIRM.orders, employees: FIRM.employees })
    const lines = [...firm.orders, ...firm.quotations].reduce((sum, { lines: each }) => sum + each.length, 0)
    expect(lines + Object.values(counts).reduce((sum, count) => sum + count, 0)).toBeGreaterThan(100_000)
    // Something for each thing the page does: to invoice, open, overdue.
    for (const status of ['open', 'done', 'invoiced'] as const) expect(firm.orders.filter((order) => order.status === status).length).toBeGreaterThan(20)
    expect(firm.invoices.filter(({ openCents }) => openCents > 0).length).toBeGreaterThan(50)
  })

  test.each([FIRM_SEED, 1, 2, 3])('keeps its books in order, from seed %i', (seed) => {
    expect(firmProblems(generateFirm(seed))).toEqual([])
  })

  // SIX's own examples of a QR reference and the recursive check digit; a
  // wrong one is an invoice no bank pays.
  test('gives each invoice a reference a bank takes', () => {
    for (const reference of ['210000000003139471430009017', '000000000000000000000000000'])
      expect(checkDigit(reference.slice(0, 26))).toBe(Number(reference[26]))
    expect(referenceOf(1042, 7)).toMatch(/^0{8}1042\d{14}\d$/)
    expect(new Set(firm.orders.map(({ reference }) => reference)).size).toBe(firm.orders.length)
  })

  // The database rounds half up, line by line; a sum rounded once at the end
  // is some other sum.
  test('rounds as the database does, a line at a time, and to five Rappen at the end', () => {
    expect(lineCents({ quantity: 1_50, unitPriceCents: 3 })).toBe(5)
    const lines = [{ lineNo: 1, articleNo: 'a', quantity: 1_00, unitPriceCents: 100_00 }]
    expect([netCents(lines), invoiceCents(lines)]).toEqual([100_00, 108_10])
    expect(invoiceCents([{ ...lines[0], lineNo: 1, articleNo: 'a', quantity: 1_00, unitPriceCents: 1_02 }])).toBe(1_10)
  })
})

describe('the rules', () => {
  const [order] = firm.orders
  const [invoice] = firm.invoices
  const broken: Record<string, Partial<FirmData>> = {
    'two orders have one invoice number': { orders: firm.orders.map((each, at) => (at === 1 ? { ...each, invoiceNo: order?.invoiceNo ?? '' } : each)) },
    'due before it is billed': { orders: firm.orders.map((each, at) => (at === 0 ? { ...each, dueOn: '2020-01-01' } : each)) },
    'check digit is another': {
      orders: firm.orders.map((each, at) =>
        at === 0 ? { ...each, reference: `${each.reference.slice(0, 26)}${String((Number(each.reference[26]) + 1) % 10)}` } : each,
      ),
    },
    'has no invoice': { invoices: firm.invoices.slice(1) },
    'something else than its order': { invoices: firm.invoices.map((each, at) => (at === 0 ? { ...each, amountCents: each.amountCents + 5 } : each)) },
    'open by something else': { payments: firm.payments.filter(({ invoiceNo }) => invoiceNo !== invoice?.no) },
    'before its invoice': { payments: firm.payments.map((each, at) => (at === 0 ? { ...each, paidOn: '2020-01-01' } : each)) },
    'before it is due': { reminders: firm.reminders.map((each, at) => (at === 0 ? { ...each, sentOn: '2020-01-01' } : each)) },
    'would be invoiced on another day': {
      orders: firm.orders.map((each) => (each.status === 'done' ? { ...each, invoicedOn: '2026-10-01', dueOn: '2026-12-01' } : each)),
    },
    'bills other hours than its reports hold': { reports: firm.reports.map((each, at) => (at === 0 ? { ...each, hours: each.hours + 25 } : each)) },
    'nothing to be righted': { reports: firm.reports.filter(({ orderId }) => orderId !== firm.orders.find(({ status }) => status === 'done')?.id) },
    'open for longer than anybody waits': { invoices: firm.invoices.map((each, at) => (at === 0 ? { ...each, openCents: 5 } : each)) },
    'not numbered as they went out': {
      orders: firm.orders.map((each) => (each.invoiceNo?.endsWith('-00005') === true ? { ...each, invoiceNo: 'R-2021-99999' } : each)),
    },
    'before it is ordered': { reports: firm.reports.map((each, at) => (at === 0 ? { ...each, workedOn: '2020-01-01' } : each)) },
  }

  // A rule that never found anything is a rule nobody has seen work.
  test.each(Object.entries(broken))('find a firm whose books say %s, and no SQL is written of it', (said, change) => {
    const data = { ...firm, ...change }
    expect(firmProblems(data).join('\n')).toContain(said)
    expect(() => firmSql(data)).toThrow(said)
  })
})
