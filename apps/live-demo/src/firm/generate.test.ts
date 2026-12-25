import { describe, expect, test } from 'vitest'
import { FIRMS, firmNamed } from './firms.js'
import { generateFirm } from './generate.js'
import { firmProblems } from './invariants.js'
import type { FirmData } from './model.js'
import { checkDigit, CREDITOR_REFERENCE, FIRM, invoiceCents, lineCents, netCents, QR_REFERENCE } from './model.js'
import { firmSql, renderFirmSql } from './render.js'

/** The building services firms of the live demo (0215, 0222): the same rows on every build, a firm's books in order, and rules that find one that is not. */
const { swiss, german } = FIRMS
const firms = { swiss: generateFirm(swiss), german: generateFirm(german) }

describe.each([
  ['swiss', swiss],
  ['german', german],
] as const)('the %s firm', (called, kind) => {
  const firm = firms[called]

  // Rows that differ from build to build make every picture, every number a
  // page names and every report of a fault about some other data.
  test('is the same rows for one seed, and others for another', () => {
    expect(renderFirmSql(kind, generateFirm(kind))).toBe(renderFirmSql(kind, firm))
    expect(renderFirmSql(kind, generateFirm(kind, kind.seed + 1))).not.toBe(renderFirmSql(kind, firm))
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

  test.each([kind.seed, 1, 2, 3])('keeps its books in order, from seed %i', (seed) => {
    expect(firmProblems(generateFirm(kind, seed), kind)).toEqual([])
  })

  // Two orders under one reference are one payment nobody can place.
  test('gives each order a reference of its own', () => {
    expect(new Set(firm.orders.map(({ reference }) => reference)).size).toBe(firm.orders.length)
  })

  // An invoice says on which day the work was done, and an open order has none.
  test('says of each order that is done on which day, and whose it is', () => {
    for (const order of firm.orders) expect([order.id, order.performedOn === null]).toEqual([order.id, order.status === 'open'])
    const businesses = firm.customers.filter(({ business }) => business).length
    expect(businesses).toBeGreaterThan(FIRM.customers / 3)
    expect(businesses).toBeLessThan((FIRM.customers * 2) / 3 + 60)
  })
})

describe('what a country decides', () => {
  test('is asked for by name, and any other name is refused with those there are', () => {
    expect(firmNamed('german')).toBe(german)
    for (const other of [undefined, '', 'french', 'toString']) expect(() => firmNamed(other)).toThrow('swiss or german')
  })

  // SIX's own examples of a QR reference and the recursive check digit, and
  // ISO 11649's of a creditor reference; a wrong one is an invoice no bank pays.
  test('is the reference a bank takes', () => {
    for (const reference of ['210000000003139471430009017', '000000000000000000000000000']) {
      expect(checkDigit(reference.slice(0, 26))).toBe(Number(reference[26]))
      expect(QR_REFERENCE.holds(reference)).toBe(true)
    }
    expect(QR_REFERENCE.of(1042, 7)).toMatch(/^0{8}1042\d{14}\d$/)
    expect(CREDITOR_REFERENCE.holds('RF18539007547034')).toBe(true)
    expect(CREDITOR_REFERENCE.holds('RF19539007547034')).toBe(false)
    expect(CREDITOR_REFERENCE.of(1042, 7)).toMatch(/^RF\d\d1042000007$/)
    expect(CREDITOR_REFERENCE.holds(CREDITOR_REFERENCE.of(1042, 7))).toBe(true)
  })

  // The first order a visitor of the German page meets becomes an e-invoice,
  // which a person at home is not sent; and the firm bills enough in a year
  // that it has to send them from 2027 on.
  test('is, in Germany, that the first order to invoice is a business’s and the firm large enough to owe an e-invoice', () => {
    const { orders, customers, invoices } = firms.german
    const first = orders.find(({ status }) => status === 'done')
    expect(customers.find(({ no }) => no === first?.customerNo)?.business).toBe(true)
    const billed = invoices.filter(({ invoicedOn }) => invoicedOn > '2025-09-30').reduce((sum, { amountCents }) => sum + amountCents, 0)
    expect(billed / 1.19).toBeGreaterThan(800_000_00)
  })

  // A Swiss word on a German firm's sheet is the first thing a German reader sees.
  test('is how its words are spelled', () => {
    expect(JSON.stringify(german.words)).not.toMatch(/strasse|gefäss|gross|aussen|Offert|Rapport|CHF|Rappen/i)
    expect(JSON.stringify(swiss.words)).not.toMatch(/ß/)
  })

  // The database rounds half up, line by line; a sum rounded once at the end
  // is some other sum.
  test('is rounded as the database does, a line at a time, and to five Rappen or the cent at the end', () => {
    expect(lineCents({ quantity: 1_50, unitPriceCents: 3 })).toBe(5)
    const lines = [{ lineNo: 1, articleNo: 'a', quantity: 1_00, unitPriceCents: 100_00 }]
    expect([netCents(lines), invoiceCents(lines, swiss), invoiceCents(lines, german)]).toEqual([100_00, 108_10, 119_00])
    const odd = [{ lineNo: 1, articleNo: 'a', quantity: 1_00, unitPriceCents: 1_02 }]
    expect([invoiceCents(odd, swiss), invoiceCents(odd, german)]).toEqual([1_10, 1_21])
  })
})

describe('the rules', () => {
  const firm = firms.german
  const [order] = firm.orders
  const [invoice] = firm.invoices
  const broken: Record<string, Partial<FirmData>> = {
    'two orders have one invoice number': { orders: firm.orders.map((each, at) => (at === 1 ? { ...each, invoiceNo: order?.invoiceNo ?? '' } : each)) },
    'due before it is billed': { orders: firm.orders.map((each, at) => (at === 0 ? { ...each, dueOn: '2020-01-01' } : each)) },
    'check digit is another': {
      orders: firm.orders.map((each, at) =>
        at === 0 ? { ...each, reference: `${each.reference.slice(0, -1)}${String((Number(each.reference.at(-1)) + 1) % 10)}` } : each,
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
    'done on another day': { orders: firm.orders.map((each) => (each.status === 'done' ? { ...each, performedOn: '2026-09-30' } : each)) },
    'is no business': { customers: firm.customers.map((each) => ({ ...each, business: false })) },
    'before it is ordered': { reports: firm.reports.map((each, at) => (at === 0 ? { ...each, workedOn: '2020-01-01' } : each)) },
  }

  // A rule that never found anything is a rule nobody has seen work.
  test.each(Object.entries(broken))('find a firm whose books say %s, and no SQL is written of it', (said, change) => {
    const data = { ...firm, ...change }
    expect(firmProblems(data, german).join('\n')).toContain(said)
    expect(() => firmSql(german, data)).toThrow(said)
  })
})
