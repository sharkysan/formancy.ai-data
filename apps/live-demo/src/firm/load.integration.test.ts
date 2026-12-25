import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { POSTGRES_IMAGE, startPostgresContainer } from '@formancy/data-fixtures'
import type { StartedPostgreSqlContainer, StartedServer } from '@formancy/data-fixtures'
import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { generateFirm } from './generate.js'
import { invoiceCents } from './model.js'
import { firmSql } from './render.js'

/**
 * The firm's SQL loaded into PostgreSQL 17 as the image loads it, and its
 * sums asked after every kind of change (0215): a kept sum drifts where a
 * change was not thought of, and a chart of it is wrong without an error.
 *
 * The beforeAll prints a "demo firm" line: rows, bytes, how long the load
 * took and what it adds to the database.
 */
const file = (name: string): string => readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'deploy', 'demo', name), 'utf8')
const firm = generateFirm()
let started: StartedServer<StartedPostgreSqlContainer>
let db: postgres.Sql

/** How many rows of each kept table differ from what the lines come to. */
async function drift(): Promise<Record<string, number>> {
  const [row] = await db`
    with line as (
      select o.ordered_on, o.customer_no, a.group_id, round(l.quantity * l.unit_price, 2) as part
      from firm.work_order_line l join firm.work_order o on o.id = l.order_id join firm.article a using (article_no)),
    m as (select date_trunc('month', ordered_on)::date as month, sum(part) as total from line group by 1),
    c as (select extract(year from ordered_on)::int as year, customer_no, sum(part) as total from line group by 1, 2),
    g as (select date_trunc('month', ordered_on)::date as month, group_id, sum(part) as total from line group by 1, 2)
    select
      (select count(*)::int from m full join firm.turnover_month t using (month) where coalesce(total, 0) <> coalesce(amount, 0)) as month,
      (select count(*)::int from c full join firm.turnover_customer t using (year, customer_no) where coalesce(total, 0) <> coalesce(amount, 0)) as customer,
      (select count(*)::int from g full join firm.turnover_group t using (month, group_id) where coalesce(total, 0) <> coalesce(amount, 0)) as article_group`
  return { ...row }
}
const EXACT = { month: 0, customer: 0, article_group: 0 }

beforeAll(async () => {
  started = await startPostgresContainer(POSTGRES_IMAGE)
  const sql = firmSql(firm)
  await started.container.copyContentToContainer([
    { content: file('firm.sql'), target: '/firm/firm.sql' },
    { content: sql, target: '/firm/firm-data.sql' },
    { content: file('firm-triggers.sql'), target: '/firm/firm-triggers.sql' },
  ])
  db = postgres(started.container.getConnectionUri(), { onnotice: () => {}, max: 1 })
  const size = async (): Promise<number> => Number((await db`select pg_database_size(current_database()) as bytes`)[0]?.['bytes'])
  const empty = await size()
  const from = performance.now()
  const files = ['firm.sql', 'firm-data.sql', 'firm-triggers.sql'].flatMap((name) => ['-f', `/firm/${name}`])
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
    ...files,
  ])
  const took = Math.round(performance.now() - from)
  if (load.exitCode !== 0) throw new Error(load.stderr)
  const lines = [...firm.orders, ...firm.quotations].reduce((sum, { lines: each }) => sum + each.length, 0)
  const rows = lines + Object.values(firm).reduce((sum, each) => sum + (each as readonly unknown[]).length, 0)
  console.log(
    `demo firm: ${String(rows)} rows, ${String(Buffer.byteLength(sql))} bytes of SQL, loaded in ${String(took)} ms, adding ${String((await size()) - empty)} bytes`,
  )
})

afterAll(async () => {
  await db?.end()
  await started?.container.stop()
})

describe("the firm's kept sums", () => {
  test('are, as loaded, what the lines come to', async () => {
    expect(await drift()).toEqual(EXACT)
  })

  // A chart's months: one named after another is a bar under the wrong name.
  test('name each month as a chart does', async () => {
    const rows =
      await db`select to_char(month, 'YYYY-MM') as month, label from firm.turnover_month union select to_char(month, 'YYYY-MM'), label from firm.turnover_group`
    const names = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
    expect(rows.length).toBeGreaterThan(50)
    for (const { month, label } of rows as unknown as Array<{ month: string; label: string }>)
      expect([month, label]).toEqual([month, `${String(names[Number(month.slice(5)) - 1])} ${month.slice(2, 4)}`])
  })

  // Each way a line's part can move from one row to another.
  test('follow a line put in, changed, moved and taken away, and an order deleted', async () => {
    const [order, other] = await db`select o.id from firm.work_order o where status = 'done' order by id limit 2`
    const [id, second] = [order?.['id'] as string, other?.['id'] as string]
    const [article, dearer] = await db`select article_no, name, unit, price from firm.article order by price limit 2`
    const steps: Record<string, () => Promise<unknown>> = {
      'a quantity': () => db`update firm.work_order_line set quantity = quantity + 3 where order_id = ${id} and line_no = 1`,
      'a price': () => db`update firm.work_order_line set unit_price = unit_price + 1.05 where order_id = ${id} and line_no = 1`,
      'put in': () =>
        db`insert into firm.work_order_line values (${id}, 99, ${article?.['article_no']}, ${article?.['name']}, ${article?.['unit']}, 2.5, 3.33)`,
      'another article': () => db`update firm.work_order_line set article_no = ${dearer?.['article_no']} where order_id = ${id} and line_no = 99`,
      'another order': () => db`update firm.work_order_line set order_id = ${second} where order_id = ${id} and line_no = 99`,
      'taken away': () => db`delete from firm.work_order_line where order_id = ${second} and line_no = 99`,
      'an order deleted': () => db`delete from firm.work_order where id = ${second}`,
    }
    for (const [what, step] of Object.entries(steps)) {
      const before = await db`select sum(amount) as total from firm.turnover_month`
      await step()
      expect([what, await drift()]).toEqual([what, EXACT])
      // Not by nothing having happened: but for the order alone, each step moves the turnover.
      if (what !== 'another article' && what !== 'another order')
        expect([what, (await db`select sum(amount) as total from firm.turnover_month`)[0]?.['total']]).not.toEqual([what, before[0]?.['total']])
    }
  })
})

describe('an order set to invoiced', () => {
  // The invoice is written twice, by the generator for what was billed and
  // by the database for what a visitor bills: one rule, or two amounts.
  test('has its invoice at what the generator would ask for, and its lines are held', async () => {
    const done = firm.orders.filter(({ status }) => status === 'done').slice(5, 25)
    for (const { id, invoiceNo, lines } of done) {
      await db`update firm.work_order set status = 'invoiced' where id = ${id}`
      const [invoice] = await db`select amount, open_amount from firm.invoice where invoice_no = ${invoiceNo}`
      expect([id, Math.round(Number(invoice?.['amount']) * 100)]).toEqual([id, invoiceCents(lines)])
      expect(invoice?.['open_amount']).toBe(invoice?.['amount'])
    }
    const [first] = done
    await expect(db`update firm.work_order_line set quantity = 1 where order_id = ${first?.id ?? 0}`).rejects.toThrow('The order is invoiced')
    await expect(db`delete from firm.work_order_line where order_id = ${first?.id ?? 0}`).rejects.toThrow('The order is invoiced')
  })

  // Two tabs of one visitor, or two of the firm's people: a line changed
  // while the invoice is written was summed as it was and stood changed, an
  // invoice for something else than its order says. Whoever comes second
  // waits for the first, and then either counts the change or is refused.
  test.each(['the line first', 'the invoice first'] as const)(
    'is billed at what its lines say when a line is changed at the same moment, %s',
    async (order) => {
      const { id, invoiceNo } = firm.orders.filter(({ status }) => status === 'done')[order === 'the line first' ? 30 : 31] ?? { id: 0, invoiceNo: '' }
      const line = (sql: postgres.ISql) => sql`update firm.work_order_line set quantity = quantity + 7 where order_id = ${id} and line_no = 1`
      const invoice = (sql: postgres.ISql) => sql`update firm.work_order set status = 'invoiced' where id = ${id}`
      const [first, second] = order === 'the line first' ? [line, invoice] : [invoice, line]
      const other = postgres(started.container.getConnectionUri(), { onnotice: () => {}, max: 1 })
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
      const [billed] = await db`select amount from firm.invoice where invoice_no = ${invoiceNo}`
      const lines = await db`select line_no, article_no, quantity, unit_price from firm.work_order_line where order_id = ${id}`
      const cents = (value: unknown): number => Math.round(Number(value) * 100)
      expect(cents(billed?.['amount'])).toBe(
        invoiceCents(
          lines.map((each, at) => ({ lineNo: at + 1, articleNo: '', quantity: cents(each['quantity']), unitPriceCents: cents(each['unit_price']) })),
        ),
      )
    },
  )
})
