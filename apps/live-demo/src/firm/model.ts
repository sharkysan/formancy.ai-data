/*
 * The building services firm's data (0215): what it is, as types and
 * constants, in the units the generator works in -- whole cents for money,
 * whole hundredths for a quantity or an hour, a day as `YYYY-MM-DD`.
 * Nothing is a float, so nothing is rounded on the way to the SQL.
 */
export { ANCHOR, dayNumber, dayOf } from '../data/model.js'

/** The seed the image's firm is generated from. Another seed is another firm (generate.test.ts). */
export const FIRM_SEED = 0x5eed_0215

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
  invoicedOn: string
  dueOn: string
  /** The QR reference of its invoice: 26 digits and their check digit. */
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

/** The value added tax an invoice adds, in tenths of a per cent. */
export const VAT = 81

/** A line's amount in cents, rounded half up as the database's `round` does. */
export const lineCents = ({ quantity, unitPriceCents }: Pick<Line, 'quantity' | 'unitPriceCents'>): number => Math.floor((quantity * unitPriceCents + 50) / 100)

/** What lines come to in cents, without the tax. */
export const netCents = (lines: readonly Line[]): number => lines.reduce((sum, line) => sum + lineCents(line), 0)

/** What an invoice asks for: the net, its tax to the cent, and the sum to five Rappen, as the starters' invoice prints it. */
export function invoiceCents(lines: readonly Line[]): number {
  const net = netCents(lines)
  const gross = net + Math.floor((net * VAT + 500) / 1000)
  return Math.floor((gross + 2) / 5) * 5
}

/** The check digit of a QR reference, modulo 10 recursively, as SIX's guidelines have it. */
export function checkDigit(digits: string): number {
  const table = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5]
  let carry = 0
  for (const digit of digits) carry = table[(carry + Number(digit)) % 10] as number
  return (10 - carry) % 10
}

/** The QR reference of the invoice of order `id` to customer `customerNo`. */
export function referenceOf(customerNo: number, id: number): string {
  const digits = `${String(customerNo).padStart(12, '0')}${String(id).padStart(14, '0')}`
  return `${digits}${String(checkDigit(digits))}`
}
