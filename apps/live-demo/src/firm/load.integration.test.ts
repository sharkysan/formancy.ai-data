import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { POSTGRES_IMAGE, startPostgresContainer } from '@formancy/data-fixtures'
import type { StartedPostgreSqlContainer, StartedServer } from '@formancy/data-fixtures'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { FIRMS } from './firms.js'
import { generateFirm } from './generate.js'
import { invoiceCents } from './model.js'
import { firmSql } from './render.js'

/**
 * Both firms' SQL loaded into PostgreSQL 17 as the image loads it, one after
 * the other in one transaction, and each one's sums asked after every kind of
 * change (0215, 0222): a kept sum drifts where a change was not thought of,
 * and a chart of it is wrong without an error; and tables written once for
 * two firms are one firm's in the other's books where a name says no schema.
 *
 * The beforeAll prints a "demo firm" line for each: rows, bytes; and how long
 * the load took and what it adds to the database.
 */
const file = (name: string): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'deploy', 'demo', name), 'utf8')
const names = ['swiss', 'german'] as const
const firms = { swiss: generateFirm(FIRMS.swiss), german: generateFirm(FIRMS.german) }
let started: StartedServer<StartedPostgreSqlContainer>
let whole: postgres.Sql

/** How many rows of each kept table differ from what the invoiced orders' lines come to. */
async function drift(db: postgres.Sql): Promise<Record<string, number>> {
  const [row] = await db`
    with line as (
      select o.invoiced_on, o.customer_no, a.group_id, round(l.quantity * l.unit_price, 2) as part
      from work_order_line l join work_order o on o.id = l.order_id join article a using (article_no) where o.status = 'invoiced'),
    m as (select date_trunc('month', invoiced_on)::date as month, sum(part) as total from line group by 1),
    c as (select extract(year from invoiced_on)::int as year, customer_no, sum(part) as total from line group by 1, 2),
    g as (select date_trunc('month', invoiced_on)::date as month, group_id, sum(part) as total from line group by 1, 2)
    select
      (select count(*)::int from m full join turnover_month t using (month) where coalesce(total, 0) <> coalesce(amount, 0)) as month,
      (select count(*)::int from c full join turnover_customer t using (year, customer_no) where coalesce(total, 0) <> coalesce(amount, 0)) as customer,
      (select count(*)::int from g full join turnover_group t using (month, group_id) where coalesce(total, 0) <> coalesce(amount, 0)) as article_group`
  return { ...row }
}
const EXACT = { month: 0, customer: 0, article_group: 0 }

/** A connection that reads and writes one firm's tables: their names alone, as firm.sql writes them. */
const inside = (schema: string): postgres.Sql =>
  postgres(started.container.getConnectionUri(), { onnotice: () => {}, max: 1, connection: { search_path: schema } })

beforeAll(async () => {
  started = await startPostgresContainer(POSTGRES_IMAGE)
  const sql = names.map((name) => ({ name, content: firmSql(FIRMS[name], firms[name]) }))
  await started.container.copyContentToContainer([
    { content: file('firm.sql'), target: '/firm/firm.sql' },
    { content: file('firm-triggers.sql'), target: '/firm/firm-triggers.sql' },
    ...sql.map(({ name, content }) => ({ content, target: `/firm/firm-${name}.sql` })),
  ])
  whole = postgres(started.container.getConnectionUri(), { onnotice: () => {}, max: 1 })
  const size = async (): Promise<number> => Number((await whole`select pg_database_size(current_database()) as bytes`)[0]?.['bytes'])
  const empty = await size()
  const from = performance.now()
  const load = await started.container.exec([
    'psql',
    '-v',
    'ON_ERROR_STOP=1',
    '-X',
    '-q',
    '-1',
    '-U',
    started.container.getUsername(),
    '-d',
    started.container.getDatabase(),
    ...names.flatMap((name) => ['-f', `/firm/firm-${name}.sql`]),
  ])
  const took = Math.round(performance.now() - from)
  if (load.exitCode !== 0) throw new Error(load.stderr)
  for (const { name, content } of sql) {
    const firm = firms[name]
    const lines = [...firm.orders, ...firm.quotations].reduce((sum, { lines: each }) => sum + each.length, 0)
    const rows = lines + Object.values(firm).reduce((sum, each) => sum + (each as readonly unknown[]).length, 0)
    console.log(`demo firm, ${name}: ${String(rows)} rows, ${String(Buffer.byteLength(content))} bytes of SQL`)
  }
  console.log(`demo firms: loaded in ${String(took)} ms, adding ${String((await size()) - empty)} bytes`)
})

afterAll(async () => {
  await whole?.end()
  await started?.container.stop()
})

describe.each(names)('the %s firm', (name) => {
  const [kind, firm] = [FIRMS[name], firms[name]]
  let db: postgres.Sql
  beforeAll(() => {
    db = inside(kind.schema)
  })
  afterAll(async () => {
    await db.end()
  })

  describe('its kept sums', () => {
    test('are, as loaded, what the lines come to', async () => {
      expect(await drift(db)).toEqual(EXACT)
    })

    // A chart's months: one named after another is a bar under the wrong name.
    test('name each month as a chart does', async () => {
      const rows =
        await db`select to_char(month, 'YYYY-MM') as month, label from turnover_month union select to_char(month, 'YYYY-MM'), label from turnover_group`
      const names = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
      expect(rows.length).toBeGreaterThan(50)
      for (const { month, label } of rows as unknown as Array<{ month: string; label: string }>)
        expect([month, label]).toEqual([month, `${String(names[Number(month.slice(5)) - 1])} ${month.slice(2, 4)}`])
    })

    // The list a visitor reads what there is from: a table left out of it, or a
    // number typed, would be believed.
    test('are listed with every other table of the firm, each at the rows it has', async () => {
      const tables = await db`select table_name as name from information_schema.tables where table_schema = ${kind.schema} and table_name <> 'contents'`
      const counted = await Promise.all(tables.map(async ({ name }) => Number((await db`select count(*) as rows from ${db(name as string)}`)[0]?.['rows'])))
      const [listed] = await db`select sum(row_count) as rows, count(*) as tables from contents`
      expect([Number(listed?.['rows']), Number(listed?.['tables'])]).toEqual([counted.reduce((sum, rows) => sum + rows, 0), tables.length - 2])
    })

    test('name each month’s business year, which begins in October', async () => {
      const rows =
        await db`select month::text as month, business_year as year from turnover_month where month in ('2025-09-01', '2025-10-01', '2026-01-01', '2026-09-01') order by month`
      expect(rows.map(({ month, year }) => [month, year])).toEqual([
        ['2025-09-01', '2024/25'],
        ['2025-10-01', '2025/26'],
        ['2026-01-01', '2025/26'],
        ['2026-09-01', '2025/26'],
      ])
    })

    // Work nobody has billed is no turnover: a sum that moved with a quantity
    // would say the firm had earned what no customer has been asked for.
    test('stand still while an order is changed, and take in what it billed once it is invoiced', async () => {
      const total = async (): Promise<number> => Math.round(Number((await db`select sum(amount) as total from turnover_month`)[0]?.['total']) * 100)
      const [order, other] =
        await db`select id, (select sum(amount) from work_order_line where order_id = o.id) as net from work_order o where status = 'done' order by id limit 2`
      const [id, second] = [order?.['id'] as string, other?.['id'] as string]
      const before = await total()
      await db`update work_order_line set quantity = quantity + 3 where order_id = ${id} and line_no = 1`
      await db`update work_order_line set unit_price = unit_price + 1.05 where order_id = ${id} and line_no = 1`
      expect([await total(), await drift(db)]).toEqual([before, EXACT])
      const [{ net } = { net: 0 }] = await db`select sum(amount) as net from work_order_line where order_id = ${id}`
      await db`update work_order set status = 'invoiced' where id = ${id}`
      expect([await total(), await drift(db)]).toEqual([before + Math.round(Number(net) * 100), EXACT])
      // A second of the same month, whose rows are there by now.
      await db`update work_order set status = 'invoiced' where id = ${second}`
      expect(await drift(db)).toEqual(EXACT)
      // The list of what there is counted along.
      const [listed] = await db`select row_count, (select count(*)::int from invoice) as rows from contents where name = 'Rechnungen'`
      expect(listed?.['row_count']).toBe(listed?.['rows'])
      // And one nobody has billed is gone without a trace.
      await db`delete from work_order where id = (select min(id) from work_order where status = 'open' and not exists (select from work_report where order_id = work_order.id))`
      expect(await drift(db)).toEqual(EXACT)
    })
  })

  // An invoice says on which day the work was done, and a German e-invoice is
  // refused without it: an order a visitor sets to done themselves has a day too.
  describe('an order set to done', () => {
    test('was done on the last day of its reports, or today where nobody wrote one, and is not once it is open again', async () => {
      const performed = async (id: number, status: string): Promise<unknown> =>
        (await db`update work_order set status = ${status} where id = ${id} returning performed_on::text`)[0]?.['performed_on']
      const [unwritten] = await db`select max(id)::int as id from work_order where status = 'open'`
      expect(await performed(unwritten?.['id'] as number, 'done')).toBe('2026-09-30')
      expect(await performed(unwritten?.['id'] as number, 'open')).toBeNull()
      const written = firm.orders.filter(({ status }) => status === 'done').at(-1)
      expect(await performed(written?.id ?? 0, 'open')).toBeNull()
      expect(await performed(written?.id ?? 0, 'done')).toBe(written?.performedOn)
    })
  })

  describe('an order set to invoiced', () => {
    // The invoice is written twice, by the generator for what was billed and
    // by the database for what a visitor bills: one rule, or two amounts.
    test('has its invoice at what the generator would ask for, and its lines are held', async () => {
      const done = firm.orders.filter(({ status }) => status === 'done').slice(5, 25)
      const last = firm.invoices.length
      for (const [at, { id, lines }] of done.entries()) {
        await db`update work_order set status = 'invoiced' where id = ${id}`
        const [invoice] =
          await db`select i.amount, i.open_amount, i.invoice_no, o.invoice_no as ordered from invoice i join work_order o on o.id = i.order_id where o.id = ${id}`
        expect([id, Math.round(Number(invoice?.['amount']) * 100)]).toEqual([id, invoiceCents(lines, kind)])
        expect(invoice?.['open_amount']).toBe(invoice?.['amount'])
        // The next number, none left out, whichever order is billed first: two were by the case before.
        expect([invoice?.['invoice_no'], invoice?.['ordered']]).toEqual(Array(2).fill(`R-2026-${String(last + 3 + at).padStart(5, '0')}`))
      }
      const [first] = done
      await expect(db`update work_order_line set quantity = 1 where order_id = ${first?.id ?? 0}`).rejects.toThrow('The order is invoiced')
      await expect(db`delete from work_order_line where order_id = ${first?.id ?? 0}`).rejects.toThrow('The order is invoiced')
    })

    // Two tabs of one visitor, or two of the firm's people: a line changed
    // while the invoice is written was summed as it was and stood changed, an
    // invoice for something else than its order says. Whoever comes second
    // waits for the first, and then either counts the change or is refused.
    test.each(['the line first', 'the invoice first'] as const)(
      'is billed at what its lines say when a line is changed at the same moment, %s',
      async (order) => {
        const { id } = firm.orders.filter(({ status }) => status === 'done')[order === 'the line first' ? 30 : 31] ?? { id: 0 }
        const line = (sql: postgres.ISql) => sql`update work_order_line set quantity = quantity + 7 where order_id = ${id} and line_no = 1`
        const invoice = (sql: postgres.ISql) => sql`update work_order set status = 'invoiced' where id = ${id}`
        const [first, second] = order === 'the line first' ? [line, invoice] : [invoice, line]
        const other = inside(kind.schema)
        try {
          let late: Promise<unknown> = Promise.resolve()
          await db.begin(async (held) => {
            await first(held)
            late = second(other).then(
              () => 'done',
              (error: unknown) => String(error),
            )
            // Long enough for the second to have run, had nothing held it.
            await Promise.race([late, new Promise((resolve) => setTimeout(resolve, 1000))])
          })
          const answer = await late
          if (order === 'the invoice first') expect(answer).toContain('The order is invoiced')
          else expect(answer).toBe('done')
        } finally {
          await other.end()
        }
        const [billed] = await db`select amount from invoice where order_id = ${id}`
        const lines = await db`select line_no, article_no, quantity, unit_price from work_order_line where order_id = ${id}`
        const cents = (value: unknown): number => Math.round(Number(value) * 100)
        expect(cents(billed?.['amount'])).toBe(
          invoiceCents(
            lines.map((each, at) => ({ lineNo: at + 1, articleNo: '', quantity: cents(each['quantity']), unitPriceCents: cents(each['unit_price']) })),
            kind,
          ),
        )
      },
    )
  })
})

// One text makes both firms' tables. A name in it that says a schema, or a
// function that looks for its tables wherever its caller stands, and one
// firm's invoice is written into the other's books.
describe('two firms of one text', () => {
  test('keep apart: an invoice of one changes nothing of the other', async () => {
    const [swiss, german] = names.map((name) => inside(FIRMS[name].schema)) as [postgres.Sql, postgres.Sql]
    const books = async (of: postgres.Sql) =>
      (
        await of`select (select count(*) from invoice) as invoices, (select sum(amount) from turnover_month) as turnover, (select sum(row_count) from contents) as rows`
      )[0]
    try {
      const before = await books(swiss)
      // From a connection that stands in the other firm's schema, named by its own.
      await swiss`update firm_de.work_order set status = 'invoiced' where id = (select min(id) from firm_de.work_order where status = 'done')`
      expect(await books(swiss)).toEqual(before)
      expect(await drift(german)).toEqual(EXACT)
    } finally {
      await Promise.all([swiss.end(), german.end()])
    }
  })
})
