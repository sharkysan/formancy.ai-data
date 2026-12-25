// The building services firms' part of the live demo's journey (0215, 0222): what
// their page and Formancy Report's rest on, read off the image. The rules
// themselves are held on PostgreSQL by apps/live-demo's load and publish
// tests; what only the image can show is that its database was loaded with
// them, triggers last, and that its account may do what they need.

/** Each firm's bookkeeper, what its forms' ids begin with, its tax in tenths of a per cent and its smallest coin in cents: apps/live-demo/src/firm/firms.ts's, said again, since what the image asks for is held to it. */
export const FIRMS = [
  { who: 'nora', forms: 'firm-', vat: 81, coin: 5 },
  { who: 'jonas', forms: 'firm-de-', vat: 190, coin: 1 },
]

/** An amount of a firm's as cents. */
const cents = (value) => Math.round(Number(value) * 100)

/** What an order's lines come to with the firm's tax, to its smallest coin: each line rounded half up, then the sum. */
export function billed(lines, { vat, coin }) {
  const net = lines.reduce((sum, line) => sum + Math.round((cents(line.quantity) * cents(line.unit_price)) / 100), 0)
  // In whole numbers up to the one division, which writes a half exactly: 1.081 has no exact float.
  return Math.round((net * (1000 + vat)) / (1000 * coin)) * coin
}

/** The lookups over a firm's orders, some thousands of them, which are searched as text by their number: the form that asks, and its field. */
const OVER_ORDERS = [
  ['order-line', 'work_order'],
  ['invoice', 'work_order'],
  ['work-report', 'work_order'],
]

/**
 * A bookkeeper's way from an order that is done to its invoice, each step's
 * verdict passed to `check` and the times of their searches to `timed`. `a` is
 * the visitor, `token` the bookkeeper's, `firm` one of FIRMS.
 */
export async function firmJourney({ a, token, firm, check, timed }) {
  const { who, forms } = firm
  const list = async (form, body) => {
    const answer = await a.api('POST', `/v1/forms/${forms}${form}/records/list`, { token, body })
    if (answer.status !== 200) throw new Error(`${form}'s records/list answered ${String(answer.status)} ${answer.text.slice(0, 200)}`)
    return answer.json.rows
  }
  const [order] = await list('order', { filter: [{ field: 'status', op: 'equals', value: 'done' }] })
  if (order === undefined) return check(`${who} has an order to invoice`, 'none of the firm’s orders is done')
  const lines = await list('order-line', { parent: { field: 'work_order', record: order.record } })
  const read = await a.api('POST', `/v1/forms/${forms}order/records/read`, { token, body: { record: order.record } })
  const set = await a.write(`/v1/forms/${forms}order/records/update`, token, {
    record: order.record,
    version: read.json?.version,
    answers: { ...read.json?.answers, status: 'invoiced' },
  })
  const invoices = await list('invoice', { filter: [{ field: 'invoice_no', op: 'equals', value: set.json?.answers?.invoice_no ?? 'none' }] })
  const amount = billed(
    lines.map((line) => line.answers),
    firm,
  )
  check(
    `${who} sets a done order to invoiced, and its invoice is there at what its lines come to`,
    set.status !== 200
      ? `the update answered ${String(set.status)} ${set.text.slice(0, 200)}`
      : lines.length > 0 && invoices.length === 1 && cents(invoices[0].answers.amount) === amount
        ? null
        : `${String(invoices.length)} invoices, the first at ${String(invoices[0]?.answers.amount)}, for lines that come to ${String(amount)} cents`,
  )
  const [line] = await list('order-line', { parent: { field: 'work_order', record: order.record } })
  const late = await a.write(`/v1/forms/${forms}order-line/records/update`, token, {
    record: line?.record,
    version: line?.version,
    answers: { ...line?.answers, quantity: '1.00' },
  })
  // A lookup past its deadline is a 503 (0061), which a visitor would find
  // before anybody else: each is searched for
  // figures many numbers hold, and for what none does, which reads every one.
  for (const [form, field] of OVER_ORDERS) {
    const opened = await a.api('GET', `/v1/forms/${forms}${form}`, { token })
    const source = opened.json?.form.model.fields.find(({ key }) => key === field)?.optionsSource
    const ask = (search) => a.api('POST', `/v1/forms/${forms}${form}/lookups/${String(source)}/query`, { token, body: { operation: 'read', search } })
    const some = await timed(`Search ${forms}${form}'s orders for a number`, () => ask('12'))
    const none = await timed(`Search ${forms}${form}'s orders for what none has`, () => ask('no such order'))
    check(
      `${who} searches the orders from ${form}`,
      some.status === 200 && some.json.rows.length > 0 && none.status === 200 && none.json.rows.length === 0
        ? null
        : `answered ${String(some.status)} with ${String(some.json?.rows?.length)}, and ${String(none.status)} with ${String(none.json?.rows?.length)}`,
    )
  }

  // In the firm's own words, which the database raises and the server passes on (0156).
  const held = 'The order is invoiced: its lines are its invoice’s.'
  check(
    `a line of an invoiced order is held, and ${who} is told why`,
    late.status === 422 && String(late.json?.message).includes(held) ? null : `the change answered ${String(late.status)} ${late.text.slice(0, 200)}`,
  )
}
