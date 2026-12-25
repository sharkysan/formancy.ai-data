import type { Random } from '../data/random.js'
import { stream } from '../data/random.js'
import type {
  Article,
  Customer,
  Employee,
  FirmData,
  FirmKind,
  Installation,
  Invoice,
  Line,
  OrderStatus,
  Payment,
  Quotation,
  Reminder,
  WorkOrder,
  WorkReport,
} from './model.js'
import { ANCHOR, dayNumber, dayOf, FIRM, hoursOf, invoiceCents } from './model.js'
import type { FirmWords } from './words.js'

/*
 * A building services firm's data, generated: pure, deterministic, from its
 * seed and its word lists alone, counted back from the day the demo's other
 * rows are. What it must hold is invariants.ts. The shares below make the
 * rows look like a firm's -- busier before winter, growing a little a year,
 * a few customers who order often -- and nothing depends on their value.
 */
const SHARES = {
  contact: 0.55,
  email: 0.7,
  inactive: 0.06,
  installation: 0.75,
  quoted: 0.45,
  noValidUntil: 0.08,
  remark: 0.12,
  /** Paid late, paid in two parts, not paid yet though due. */
  late: 0.18,
  parts: 0.03,
  unpaid: 0.05,
  /** Of those, who has sent a part of it. */
  begun: 0.3,
  /** Work that is done and whose order says fewer hours than its reports. */
  forgotten: 0.35,
} as const

/** Whoever has not paid by then has been seen to: a firm's books hold no invoice open for years. */
const LONGEST_OPEN = 120

/** How much of a year's work falls in each month: heating before winter, air conditioning in early summer. */
const SEASON = [8, 7, 8, 8, 9, 10, 7, 7, 11, 13, 12, 7] as const
/** What each year orders against the first. */
const GROWTH = [100, 106, 111, 119, 126] as const

const anchor = dayNumber(ANCHOR)
const firstDay = dayNumber(`${String(Number(ANCHOR.slice(0, 4)) - FIRM.years)}${ANCHOR.slice(4)}`) + 1

const isWeekend = (day: number): boolean => [0, 6].includes(new Date(day * 86_400_000).getUTCDay())
/** `day`, or the Monday after it. */
function workday(day: number): number {
  let at = day
  while (isWeekend(at)) at += 1
  return at
}

function person(random: Random, { firstNames, lastNames }: FirmWords): string {
  return `${random.pick(firstNames)} ${random.pick(lastNames)}`
}

function customers(random: Random, words: FirmWords): Array<{ customer: Customer; weight: number }> {
  const taken = new Set<string>()
  return Array.from({ length: FIRM.customers }, (_, index) => {
    const [postcode, city] = random.pick(words.towns)
    const kind = random.weighted(words.customers.map((each) => [each, each.weight] as const))
    const named = (): string => {
      if (kind.of === 'person') return person(random, words)
      if (kind.of === 'town') return `${kind.name} ${city}`
      return `${kind.name} ${random.pick(words.lastNames)}${kind.always ?? (random.chance(0.4) ? ' GmbH' : '')}`
    }
    let name = named()
    // A town has one municipality: a second is somebody else.
    for (let more = 0; taken.has(`${name} ${city}`); more += 1) name = more < 4 ? named() : `${person(random, words)} & Co.`
    taken.add(`${name} ${city}`)
    const firm = kind.of !== 'person'
    return {
      customer: {
        no: 1001 + index,
        name,
        contact: firm && random.chance(SHARES.contact) ? person(random, words) : null,
        street: `${random.pick(words.streets)} ${String(random.int(1, 128))}`,
        postcode,
        city,
        email: random.chance(SHARES.email) ? `kunde${String(1001 + index)}@${words.mail}` : null,
        paymentDays: random.weighted(words.paymentDays),
        business: firm || name.endsWith(' & Co.'),
        active: !random.chance(SHARES.inactive),
      },
      weight: (firm ? 3 : 1) + Math.floor(random.next() ** 4 * 30),
    }
  })
}

function articles(random: Random, { groups, suppliers }: FirmWords): Array<{ article: Article; weight: number }> {
  return groups.flatMap((group, at) =>
    group.goods.flatMap(([name, cents], good) =>
      group.sizes.map(([size, share], variant) => ({
        article: {
          no: `${String(at + 1)}${String(good + 1).padStart(2, '0')}-${String(variant + 1).padStart(2, '0')}`,
          groupId: at + 1,
          supplierId: at < 2 ? null : random.int(1, suppliers.length),
          name: size === '' ? name : `${name} ${size}`,
          unit: group.unit,
          // To five Rappen, as a price list has it.
          priceCents: Math.round((cents * share) / 500) * 5,
          active: true,
        },
        weight: (group.weight * 12) / group.goods.length / group.sizes.length,
      })),
    ),
  )
}

/** The lines of one job: an hour or more of work first, then what was used, no article twice. */
function linesOf(random: Random, goods: ReadonlyArray<{ article: Article; weight: number }>): Line[] {
  const labour = goods.filter(({ article }) => article.groupId === 1)
  const rest = goods.filter(({ article }) => article.groupId !== 1)
  const count = random.int(FIRM.lines.min, FIRM.lines.max)
  const chosen = new Map<string, Article>()
  const take = (from: typeof goods): void => {
    const article = random.weighted(from.map((each) => [each.article, each.weight] as const))
    chosen.set(article.no, article)
  }
  take(labour)
  for (let tries = 0; chosen.size < count && tries < 40; tries += 1) take(rest)
  return [...chosen.values()].map((article, index) => ({
    lineNo: index + 1,
    articleNo: article.no,
    quantity:
      article.unit === 'h' ? random.int(2, 64) * 25 : article.unit === 'm' ? random.int(2, 80) * 50 : article.unit === 'Pausch.' ? 100 : random.int(1, 8) * 100,
    unitPriceCents: article.priceCents,
  }))
}

/** The days orders came in on, oldest first: more in the busy months, more each year, none at a weekend. */
function orderDays(random: Random): number[] {
  const days = Array.from({ length: anchor - firstDay + 1 }, (_, index) => firstDay + index).filter((day) => !isWeekend(day))
  const weights = days.map(
    (day) =>
      (SEASON[new Date(day * 86_400_000).getUTCMonth()] as number) * (GROWTH[Math.min(GROWTH.length - 1, Math.floor((day - firstDay) / 365.25))] as number),
  )
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  // Cut points drawn once and walked once: a weighted draw a day would read every weight seven thousand times.
  const points = Array.from({ length: FIRM.orders }, () => random.next() * total).sort((a, b) => a - b)
  const drawn: number[] = []
  let at = 0
  let sum = weights[0] as number
  for (const point of points) {
    while (point >= sum && at < days.length - 1) sum += weights[(at += 1)] as number
    drawn.push(days[at] as number)
  }
  return drawn
}

/** An order's own record; young ones are open or done, older ones invoiced. */
function statusFor(random: Random, age: number): OrderStatus {
  if (age > 45) return 'invoiced'
  return random.weighted<OrderStatus>([
    ['open', age < 14 ? 6 : 2],
    ['done', 4],
    ['invoiced', age < 7 ? 0 : 5],
  ])
}

/** `total` hundredths of hours as somebody's days at the customer's: nobody works longer than nine hours a day. */
function shifts(random: Random, total: number): number[] {
  const days: number[] = []
  for (let left = total; left > 0; left -= days.at(-1) as number) days.push(left <= 900 && random.chance(0.7) ? left : Math.min(left, random.int(4, 36) * 25))
  return days
}

/** How an invoice was paid by the anchor, and what it was reminded of. */
function settled(random: Random, invoice: Omit<Invoice, 'openCents'>, fees: FirmWords['fees']): { payments: Payment[]; reminders: Reminder[] } {
  const due = dayNumber(invoice.dueOn)
  const never = random.chance(SHARES.unpaid) && anchor - due < LONGEST_OPEN
  const late = never || random.chance(SHARES.late)
  const paidOn = late ? due + random.int(3, 70) : random.int(Math.min(dayNumber(invoice.invoicedOn) + 2, due), due)
  const reminders: Reminder[] = []
  for (const [level, after, feeCents] of [
    [1, 10, fees[0]],
    [2, 30, fees[1]],
    [3, 55, fees[2]],
  ] as const) {
    const sent = workday(due + after)
    if (sent <= anchor && (never || paidOn > sent)) reminders.push({ invoiceNo: invoice.no, sentOn: dayOf(sent), level, feeCents })
  }
  if (never || paidOn > anchor) {
    // Some send a third to begin with.
    const begun = Math.min(due + random.int(1, 20), anchor)
    const third = Math.floor(invoice.amountCents / 15) * 5
    return {
      payments: due < anchor && third > 0 && random.chance(SHARES.begun) ? [{ invoiceNo: invoice.no, paidOn: dayOf(begun), amountCents: third }] : [],
      reminders,
    }
  }
  // Half of it, to five Rappen, as anybody transfers it.
  const first = random.chance(SHARES.parts) && invoice.amountCents > 100_00 ? Math.floor(invoice.amountCents / 10) * 5 : invoice.amountCents
  const payments = [{ invoiceNo: invoice.no, paidOn: dayOf(paidOn), amountCents: first }]
  const second = paidOn + 30
  if (first < invoice.amountCents && second <= anchor) payments.push({ invoiceNo: invoice.no, paidOn: dayOf(second), amountCents: invoice.amountCents - first })
  return { payments, reminders }
}

/** The generated firm of a kind, from its own seed unless given another. Two calls with one seed are the same rows. */
export function generateFirm(kind: FirmKind, seed: number = kind.seed): FirmData {
  const { words } = kind
  const staff = stream(seed, 'employees')
  const employees: Employee[] = Array.from({ length: FIRM.employees }, (_, index) => ({
    id: index + 1,
    name: person(staff, words),
    trade: staff.weighted(words.trades),
  }))
  const buyers = customers(stream(seed, 'customers'), words)
  const goods = articles(stream(seed, 'articles'), words)
  const places = stream(seed, 'installations')
  const installations: Installation[] = buyers
    .filter(() => places.chance(SHARES.installation))
    .flatMap(({ customer }) =>
      Array.from(
        {
          length: places.weighted([
            [1, 6],
            [2, 3],
            [3, 1],
          ]),
        },
        () => customer,
      ),
    )
    .map((customer, index) => {
      const [fitted, models] = places.pick(words.installations)
      const since = places.int(firstDay - 3650, anchor - 90)
      return {
        id: index + 1,
        customerNo: customer.no,
        kind: fitted,
        model: places.pick(models),
        installedOn: dayOf(since),
        nextServiceOn: customer.active ? dayOf(workday(anchor + places.int(-20, 340))) : null,
      }
    })
  const byCustomer = new Map<number, Installation[]>()
  for (const each of installations) byCustomer.set(each.customerNo, [...(byCustomer.get(each.customerNo) ?? []), each])

  const work = stream(seed, 'orders')
  const drawBuyer = buyers.map(({ customer, weight }) => [customer, weight] as const)
  const quotations: Quotation[] = []
  const quote = (customer: Customer, day: number, lines: readonly Line[], status: Quotation['status']): number => {
    quotations.push({
      id: quotations.length + 1,
      customerNo: customer.no,
      quotedOn: dayOf(day),
      validUntil: work.chance(SHARES.noValidUntil) ? null : dayOf(day + 30),
      status,
      lines,
    })
    return quotations.length
  }
  const drawn = orderDays(work).map((day, index): WorkOrder => {
    const customer = work.weighted(drawBuyer)
    const lines = linesOf(work, goods)
    const id = index + 1
    const billed = workday(day + work.int(5, 25))
    const status: OrderStatus = billed > anchor ? (work.chance(0.6) ? 'open' : 'done') : statusFor(work, anchor - day)
    // An order nobody has invoiced would be invoiced today, the firm's own day.
    const invoiced = status === 'invoiced' ? billed : anchor
    const mine = byCustomer.get(customer.no) ?? []
    return {
      id,
      customerNo: customer.no,
      installationId: mine.length > 0 && work.chance(0.8) ? work.pick(mine).id : null,
      quotationId: work.chance(SHARES.quoted) ? quote(customer, day - work.int(4, 28), lines, 'accepted') : null,
      orderedOn: dayOf(day),
      status,
      remark: work.chance(SHARES.remark) ? work.pick(words.remarks) : null,
      invoiceNo: null,
      performedOn: null,
      invoicedOn: dayOf(invoiced),
      dueOn: dayOf(invoiced + customer.paymentDays),
      reference: kind.reference.of(customer.no, id),
      lines,
    }
  })
  // Numbered as the invoices went out, one day after the other.
  const numbered = new Map(
    drawn
      .filter(({ status }) => status === 'invoiced')
      .toSorted((a, b) => (a.invoicedOn < b.invoicedOn ? -1 : a.invoicedOn > b.invoicedOn ? 1 : a.id - b.id))
      .map((order, index) => [order.id, `R-${order.invoicedOn.slice(0, 4)}-${String(index + 1).padStart(5, '0')}`]),
  )
  // What has waited longest is the first a visitor of Formancy Report's page
  // opens: an order with a few lines, not a single one. Those before it are
  // still being worked on.
  const businesses = new Set(buyers.filter(({ customer }) => customer.business).map(({ customer }) => customer.no))
  const first =
    drawn.find(
      ({ status, lines, customerNo }) => status === 'done' && lines.length >= 4 && lines.length <= 6 && (!kind.opensOnBusiness || businesses.has(customerNo)),
    )?.id ?? 0
  const placed = drawn.map((order): WorkOrder => ({
    ...order,
    invoiceNo: numbered.get(order.id) ?? null,
    status: order.status === 'done' && order.id < first ? 'open' : order.status,
  }))
  for (let index = 0; index < FIRM.declined; index += 1) {
    const day = workday(work.int(firstDay, anchor - 1))
    quote(work.weighted(drawBuyer), Math.min(day, anchor), linesOf(work, goods), anchor - day < 30 ? 'open' : 'declined')
  }

  const hands = stream(seed, 'reports')
  const field = employees.filter(({ trade }) => trade !== words.office)
  // The order that has waited longest is the one a visitor of Formancy
  // Report's page meets first: its hours are among those nobody wrote down.
  const longest = placed.find(({ status }) => status === 'done')
  const reports: WorkReport[] = placed
    .filter(({ status }) => status !== 'open')
    .flatMap((order) => {
      const from = dayNumber(order.orderedOn)
      const until = Math.min(dayNumber(order.invoicedOn), anchor)
      const forgotten = order === longest || (order.status === 'done' && hands.chance(SHARES.forgotten)) ? hands.int(2, 10) * 25 : 0
      return shifts(hands, hoursOf(order) + forgotten).map((hours) => ({
        orderId: order.id,
        employeeId: hands.pick(field).id,
        workedOn: dayOf(Math.min(workday(hands.int(from, until)), until)),
        hours,
      }))
    })
  // Done is the day of the last of its work, which an invoice has to say.
  const lastDay = new Map<number, string>()
  for (const { orderId, workedOn } of reports) if (workedOn > (lastDay.get(orderId) ?? '')) lastDay.set(orderId, workedOn)
  const orders = placed.map((order): WorkOrder => ({ ...order, performedOn: lastDay.get(order.id) ?? null }))

  const books = stream(seed, 'payments')
  const invoices: Invoice[] = []
  const payments: Payment[] = []
  const reminders: Reminder[] = []
  for (const order of orders) {
    if (order.invoiceNo === null) continue
    const invoice = {
      no: order.invoiceNo,
      orderId: order.id,
      customerNo: order.customerNo,
      invoicedOn: order.invoicedOn,
      dueOn: order.dueOn,
      amountCents: invoiceCents(order.lines, kind),
    }
    const { payments: paid, reminders: sent } = settled(books, invoice, words.fees)
    payments.push(...paid)
    reminders.push(...sent)
    invoices.push({ ...invoice, openCents: invoice.amountCents - paid.reduce((sum, { amountCents }) => sum + amountCents, 0) })
  }
  return {
    groups: words.groups.map(({ name }, index) => ({ id: index + 1, name })),
    suppliers: words.suppliers.map(([name, city], index) => ({ id: index + 1, name, city })),
    employees,
    customers: buyers.map(({ customer }) => customer),
    installations,
    articles: goods.map(({ article }) => article),
    quotations,
    orders,
    reports,
    invoices,
    payments,
    reminders,
  }
}
