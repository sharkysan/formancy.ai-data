// The building services firm's part of the live demo's journey (0215): what
// its page and Formancy Report's rest on, read off the image. The rules
// themselves are held on PostgreSQL by apps/live-demo's load and publish
// tests; what only the image can show is that its database was loaded with
// them, triggers last, and that its account may do what they need.

/** An amount of the firm's as Rappen. */
const cents = (value) => Math.round(Number(value) * 100)

/** What an order's lines come to with tax, to five Rappen: each line rounded half up, then the sum. */
export function billed(lines) {
  const net = lines.reduce((sum, line) => sum + Math.round((cents(line.quantity) * cents(line.unit_price)) / 100), 0)
  // In whole numbers up to the one division, which writes a half exactly: 1.081 has no exact float.
  return Math.round((net * 1081) / 5000) * 5
}

/** The lookups over the firm's orders, some thousands of them, which are searched as text by their number: the form that asks, and its field. */
const OVER_ORDERS = [
  ['firm-order-line', 'work_order'],
  ['firm-invoice', 'work_order'],
  ['firm-work-report', 'work_order'],
]

/**
 * Nora's way from an order that is done to its invoice, each step's verdict
 * passed to `check` and the times of her searches to `timed`. `a` is the
 * visitor, `token` hers.
 */
export async function firmJourney({ a, token, check, timed }) {
  const list = async (form, body) => {
    const answer = await a.api('POST', `/v1/forms/${form}/records/list`, { token, body })
    if (answer.status !== 200) throw new Error(`${form}'s records/list answered ${String(answer.status)} ${answer.text.slice(0, 200)}`)
    return answer.json.rows
  }
  const [order] = await list('firm-order', { filter: [{ field: 'status', op: 'equals', value: 'done' }] })
  if (order === undefined) return check('nora has an order to invoice', 'none of the firm’s orders is done')
  const lines = await list('firm-order-line', { parent: { field: 'work_order', record: order.record } })
  const read = await a.api('POST', '/v1/forms/firm-order/records/read', { token, body: { record: order.record } })
  const set = await a.write('/v1/forms/firm-order/records/update', token, {
    record: order.record,
    version: read.json?.version,
    answers: { ...read.json?.answers, status: 'invoiced' },
  })
  const invoices = await list('firm-invoice', { filter: [{ field: 'invoice_no', op: 'equals', value: set.json?.answers?.invoice_no ?? 'none' }] })
  const amount = billed(lines.map((line) => line.answers))
  check(
    'nora sets a done order to invoiced, and its invoice is there at what its lines come to',
    set.status !== 200
      ? `the update answered ${String(set.status)} ${set.text.slice(0, 200)}`
      : lines.length > 0 && invoices.length === 1 && cents(invoices[0].answers.amount) === amount
        ? null
        : `${String(invoices.length)} invoices, the first at ${String(invoices[0]?.answers.amount)}, for lines that come to ${String(amount)} Rappen`,
  )
  const [line] = await list('firm-order-line', { parent: { field: 'work_order', record: order.record } })
  const late = await a.write('/v1/forms/firm-order-line/records/update', token, {
    record: line?.record,
    version: line?.version,
    answers: { ...line?.answers, quantity: '1.00' },
  })
  // A lookup past its deadline is a 503 (0061), which a visitor would find
  // before anybody else: each is searched for
  // figures many numbers hold, and for what none does, which reads every one.
  for (const [form, field] of OVER_ORDERS) {
    const opened = await a.api('GET', `/v1/forms/${form}`, { token })
    const source = opened.json?.form.model.fields.find(({ key }) => key === field)?.optionsSource
    const ask = (search) => a.api('POST', `/v1/forms/${form}/lookups/${String(source)}/query`, { token, body: { operation: 'read', search } })
    const some = await timed(`Search ${form}'s orders for a number`, () => ask('12'))
    const none = await timed(`Search ${form}'s orders for what none has`, () => ask('no such order'))
    check(
      `nora searches the orders from ${form}`,
      some.status === 200 && some.json.rows.length > 0 && none.status === 200 && none.json.rows.length === 0
        ? null
        : `answered ${String(some.status)} with ${String(some.json?.rows?.length)}, and ${String(none.status)} with ${String(none.json?.rows?.length)}`,
    )
  }

  // In the firm's own words, which the database raises and the server passes on (0156).
  const held = 'The order is invoiced: its lines are its invoice’s.'
  check(
    'a line of an invoiced order is held, and nora is told why',
    late.status === 422 && String(late.json?.message).includes(held) ? null : `the change answered ${String(late.status)} ${late.text.slice(0, 200)}`,
  )
}
