import type { FirmWords } from './words.js'

/*
 * The building services firms' data (0215, 0222): what it is, as types and
 * constants, in the units the generator works in -- whole cents for money,
 * whole hundredths for a quantity or an hour, a day as `YYYY-MM-DD`.
 * Nothing is a float, so nothing is rounded on the way to the SQL.
 */
export { ANCHOR, dayNumber, dayOf } from '../data/model.js'

/**
 * One firm of the demo's, which is a country's: the one set of tables,
 * rules and draws makes each, and this is all that differs (firms.ts).
 */
export interface FirmKind {
  /** The schema its tables are in, of the one database. */
  schema: 'firm' | 'firm_de'
  /** The seed its rows are generated from. Another seed is another firm (generate.test.ts). */
  seed: number
  /** The value added tax its invoices add, in tenths of a per cent. */
  vat: number
  /** The smallest amount an invoice asks for, in cents: five Rappen, or one cent. */
  coin: 1 | 5
  /** The reference a payer writes on the transfer, which its bank reads the invoice from. */
  reference: {
    of: (customerNo: number, orderId: number) => string
    /** Whether its check digits are those of the rest. */
    holds: (reference: string) => boolean
  }
  /** Whether the first order to invoice, which a visitor meets first, is a business's. */
  opensOnBusiness: boolean
  words: FirmWords
}

/** How much there is of what is drawn; the rest follows from it. */
export const FIRM = {
  years: 5,
  customers: 900,
  employees: 24,
  orders: 7_000,
  /** Quotations nobody accepted, beside those an order came of. */
  declined: 1_800,
  lines: { min: 1, max: 9 },
} as const

export type OrderStatus = 'open' | 'done' | 'invoiced'

export interface Employee {
  id: number
  name: string
  trade: string
}
export interface Customer {
  no: number
  name: string
  contact: string | null
  street: string
  postcode: string
  city: string
  email: string | null
  paymentDays: number
  /** Whether it is a business, not a person at home: in Germany it is sent an e-invoice. */
  business: boolean
  active: boolean
}
export interface Installation {
  id: number
  customerNo: number
  kind: string
  model: string
  installedOn: string
  nextServiceOn: string | null
}
export interface Article {
  no: string
  groupId: number
  supplierId: number | null
  name: string
  unit: string
  priceCents: number
  active: boolean
}
export interface Line {
  lineNo: number
  articleNo: string
  /** Hundredths. */
  quantity: number
  unitPriceCents: number
}
export interface Quotation {
  id: number
  customerNo: number
  quotedOn: string
  validUntil: string | null
  status: 'open' | 'accepted' | 'declined'
  lines: readonly Line[]
}
export interface WorkOrder {
  id: number
  customerNo: number
  installationId: number | null
  quotationId: number | null
  orderedOn: string
  status: OrderStatus
  remark: string | null
  /** Null until it is invoiced. */
  invoiceNo: string | null
  /** The day its work was done, the last of its reports'; null while it is open. */
  performedOn: string | null
  invoicedOn: string
  dueOn: string
  reference: string
  lines: readonly Line[]
}
export interface WorkReport {
  orderId: number
  employeeId: number
  workedOn: string
  /** Hundredths. */
  hours: number
}
export interface Payment {
  invoiceNo: string
  paidOn: string
  amountCents: number
}
export interface Reminder {
  invoiceNo: string
  sentOn: string
  level: number
  feeCents: number
}
export interface Invoice {
  no: string
  orderId: number
  customerNo: number
  invoicedOn: string
  dueOn: string
  amountCents: number
  openCents: number
}

export interface FirmData {
  groups: ReadonlyArray<{ id: number; name: string }>
  suppliers: ReadonlyArray<{ id: number; name: string; city: string }>
  employees: readonly Employee[]
  customers: readonly Customer[]
  installations: readonly Installation[]
  articles: readonly Article[]
  quotations: readonly Quotation[]
  orders: readonly WorkOrder[]
  reports: readonly WorkReport[]
  invoices: readonly Invoice[]
  payments: readonly Payment[]
  reminders: readonly Reminder[]
}

/** The hours an order bills, in hundredths: the lines of the group that is work, whose articles begin with its number. */
export const hoursOf = ({ lines }: Pick<WorkOrder, 'lines'>): number =>
  lines.filter(({ articleNo }) => articleNo.startsWith('1')).reduce((sum, { quantity }) => sum + quantity, 0)

/** A line's amount in cents, rounded half up as the database's `round` does. */
export const lineCents = ({ quantity, unitPriceCents }: Pick<Line, 'quantity' | 'unitPriceCents'>): number => Math.floor((quantity * unitPriceCents + 50) / 100)

/** What lines come to in cents, without the tax. */
export const netCents = (lines: readonly Line[]): number => lines.reduce((sum, line) => sum + lineCents(line), 0)

/** What an invoice asks for: the net, its tax to the cent, and the sum to the firm's smallest coin, as the starters' invoices print it. */
export function invoiceCents(lines: readonly Line[], { vat, coin }: Pick<FirmKind, 'vat' | 'coin'>): number {
  const net = netCents(lines)
  const gross = net + Math.floor((net * vat + 500) / 1000)
  return Math.floor((gross + Math.floor(coin / 2)) / coin) * coin
}

/** The check digit of a QR reference, modulo 10 recursively, as SIX's guidelines have it. */
export function checkDigit(digits: string): number {
  const table = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5]
  let carry = 0
  for (const digit of digits) carry = table[(carry + Number(digit)) % 10] as number
  return (10 - carry) % 10
}

/** A Swiss invoice's QR reference: 26 digits and their check digit. */
export const QR_REFERENCE: FirmKind['reference'] = {
  of: (customerNo, orderId) => {
    const digits = `${String(customerNo).padStart(12, '0')}${String(orderId).padStart(14, '0')}`
    return `${digits}${String(checkDigit(digits))}`
  },
  holds: (reference) => /^\d{27}$/.test(reference) && checkDigit(reference.slice(0, 26)) === Number(reference[26]),
}

/** ISO 7064's MOD 97-10 of a text of capitals and digits, a letter read as its two-digit number, A as 10. */
const remainder97 = (text: string): bigint => BigInt([...text].map((each) => String(parseInt(each, 36))).join('')) % 97n

/** A creditor reference (ISO 11649), which a SEPA transfer carries: `RF`, two check digits, and the customer and the order. */
export const CREDITOR_REFERENCE: FirmKind['reference'] = {
  of: (customerNo, orderId) => {
    const rest = `${String(customerNo)}${String(orderId).padStart(6, '0')}`
    return `RF${String(98n - remainder97(`${rest}RF00`)).padStart(2, '0')}${rest}`
  },
  holds: (reference) => /^RF\d{2}[0-9A-Z]{1,21}$/.test(reference) && remainder97(`${reference.slice(4)}${reference.slice(0, 4)}`) === 1n,
}
