import type { FirmData, FirmKind } from './model.js'
import { ANCHOR, dayNumber, hoursOf, invoiceCents, netCents } from './model.js'

/*
 * What a firm's data holds, whatever the seed: the rules a bookkeeper
 * would find broken, which no key and no check of the schema says. Each
 * problem is a sentence, and a build whose data has one stops.
 */
export function firmProblems(data: FirmData, kind: FirmKind): string[] {
  const problems: string[] = []
  const say = (holds: boolean, problem: string): void => {
    if (!holds && problems.length < 20) problems.push(problem)
  }
  const anchor = dayNumber(ANCHOR)
  const orders = new Map(data.orders.map((order) => [order.id, order]))
  const customers = new Map(data.customers.map((customer) => [customer.no, customer]))
  const places = new Map(data.installations.map((each) => [each.id, each]))
  const invoices = new Map(data.invoices.map((invoice) => [invoice.no, invoice]))
  const articles = new Set(data.articles.map(({ no }) => no))

  const numbers = data.orders.flatMap(({ invoiceNo }) => (invoiceNo === null ? [] : [invoiceNo]))
  say(new Set(numbers).size === numbers.length, 'two orders have one invoice number')
  // A gap or a number out of its order is what an auditor asks about first.
  const billed = data.orders
    .flatMap(({ invoiceNo, invoicedOn }) => (invoiceNo === null ? [] : [{ at: Number(invoiceNo.slice(7)), invoicedOn }]))
    .toSorted((a, b) => a.at - b.at)
  say(
    billed.every(({ at, invoicedOn }, index) => at === index + 1 && (billed[index - 1]?.invoicedOn ?? '') <= invoicedOn),
    'the invoices are not numbered as they went out',
  )
  for (const order of data.orders) {
    const at = `order ${String(order.id)}`
    const place = order.installationId === null ? undefined : places.get(order.installationId)
    say(customers.has(order.customerNo), `${at} is nobody's`)
    say(order.installationId === null || place?.customerNo === order.customerNo, `${at} is at another customer's installation`)
    say(order.lines.length > 0 && new Set(order.lines.map(({ articleNo }) => articleNo)).size === order.lines.length, `${at} has no line, or one article twice`)
    say(
      order.lines.every(({ articleNo }) => articles.has(articleNo)),
      `${at} sells what the firm has not`,
    )
    say(
      dayNumber(order.orderedOn) <= anchor && order.orderedOn <= order.invoicedOn && order.invoicedOn <= order.dueOn,
      `${at} is billed before it is ordered, or due before it is billed`,
    )
    say(kind.reference.holds(order.reference), `${at} has a reference whose check digit is another`)
    say(order.status !== 'invoiced' || dayNumber(order.invoicedOn) <= anchor, `${at} is invoiced on a day to come`)
    say(order.status === 'invoiced' || order.invoicedOn === ANCHOR, `${at} would be invoiced on another day than today`)
    say(
      order.status === 'invoiced' ? invoices.has(order.invoiceNo ?? '') : order.invoiceNo === null,
      `${at} is invoiced and has no invoice, or the other way round`,
    )
  }
  for (const quotation of data.quotations)
    say(dayNumber(quotation.quotedOn) <= anchor && netCents(quotation.lines) > 0, `quotation ${String(quotation.id)} is of a day to come, or of nothing`)

  const paid = new Map<string, number>()
  for (const { invoiceNo, amountCents, paidOn } of data.payments) {
    paid.set(invoiceNo, (paid.get(invoiceNo) ?? 0) + amountCents)
    say(
      (invoices.get(invoiceNo)?.invoicedOn ?? '9') <= paidOn && dayNumber(paidOn) <= anchor,
      `a payment of ${invoiceNo} is made before its invoice, or on a day to come`,
    )
  }
  for (const invoice of data.invoices) {
    const order = orders.get(invoice.orderId)
    say(order !== undefined && invoice.amountCents === invoiceCents(order.lines, kind), `invoice ${invoice.no} asks for something else than its order's lines`)
    say(invoice.openCents === 0 || anchor - dayNumber(invoice.dueOn) < 150, `invoice ${invoice.no} is open for longer than anybody waits`)
    say(
      invoice.openCents >= 0 && invoice.openCents === invoice.amountCents - (paid.get(invoice.no) ?? 0),
      `invoice ${invoice.no} is open by something else than what is not paid`,
    )
  }
  for (const { invoiceNo, sentOn, level } of data.reminders)
    say((invoices.get(invoiceNo)?.dueOn ?? '9') < sentOn && dayNumber(sentOn) <= anchor && level <= 3, `${invoiceNo} is reminded of before it is due`)
  // The day an invoice says the work was done is a day somebody was there.
  const last = new Map<number, string>()
  for (const { orderId, workedOn } of data.reports) if (workedOn > (last.get(orderId) ?? '')) last.set(orderId, workedOn)
  for (const order of data.orders)
    say(order.performedOn === (last.get(order.id) ?? null), `order ${String(order.id)} was done on another day than its last report's`)
  // What was billed was worked: an order says its reports' hours once it is invoiced, and may say fewer until then.
  const worked = new Map<number, number>()
  for (const { orderId, hours } of data.reports) worked.set(orderId, (worked.get(orderId) ?? 0) + hours)
  for (const order of data.orders) {
    const hours = worked.get(order.id) ?? 0
    say(
      order.status === 'open' ? hours === 0 : order.status === 'invoiced' ? hours === hoursOf(order) : hours >= hoursOf(order),
      `order ${String(order.id)} bills other hours than its reports hold`,
    )
  }
  const waiting = data.orders.find(({ status }) => status === 'done')
  say(waiting === undefined || (worked.get(waiting.id) ?? 0) > hoursOf(waiting), 'the order that waited longest has nothing to be righted')
  say(!kind.opensOnBusiness || waiting === undefined || customers.get(waiting.customerNo)?.business === true, "the order that waited longest is no business's")
  for (const { orderId, workedOn } of data.reports)
    say(
      (orders.get(orderId)?.orderedOn ?? '9') <= workedOn && dayNumber(workedOn) <= anchor,
      `work on order ${String(orderId)} is done before it is ordered, or on a day to come`,
    )
  return problems
}
