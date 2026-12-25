/*
 * The people a visitor signs in as, and what each may do.
 *
 * ROLE_GRANTS is the one statement of it. image/forms.ts derives each
 * form's policy operations from it, the server refuses a grant a form does
 * not offer when the image's build publishes (validatePolicy), and
 * image/publish.integration.test.ts reads each persona's menu back from the
 * real server against it. The sentence the page shows for a persona is
 * derived from it here, so the page cannot say a persona does what the
 * policy does not grant.
 *
 * Names after the getting-started guide's clerks, no surnames. No
 * administrator: the running container has no administrator's plane.
 */
import type { PolicyOperation } from '@formancy/data-core'
import { TENANTS } from './data/model.js'
import type { Tenant } from './data/model.js'

/** The forms the image publishes, by id, in the order a sentence names them, with what it calls their records. */
export const DEMO_FORMS = [
  { id: 'customer', records: 'customers' },
  { id: 'order', records: 'orders' },
  { id: 'order-line', records: 'order lines' },
  { id: 'delivery', records: 'deliveries' },
  // The Swiss building services firm's (0215), which has no tenants.
  { id: 'firm-customer', records: 'customers' },
  { id: 'firm-installation', records: 'installations' },
  { id: 'firm-article', records: 'articles' },
  { id: 'firm-quotation', records: 'quotations' },
  { id: 'firm-quotation-line', records: 'quotation lines' },
  { id: 'firm-order', records: 'orders' },
  { id: 'firm-order-line', records: 'order lines' },
  { id: 'firm-work-report', records: 'work reports' },
  { id: 'firm-invoice', records: 'invoices' },
  { id: 'firm-payment', records: 'payments' },
  { id: 'firm-reminder', records: 'reminders' },
  { id: 'firm-turnover-month', records: 'turnover by month' },
  { id: 'firm-turnover-customer', records: 'turnover by customer' },
  { id: 'firm-turnover-group', records: 'turnover by article group' },
  { id: 'firm-contents', records: 'contents' },
  // The German one's (0222), of the same tables.
  { id: 'firm-de-customer', records: 'customers' },
  { id: 'firm-de-installation', records: 'installations' },
  { id: 'firm-de-article', records: 'articles' },
  { id: 'firm-de-quotation', records: 'quotations' },
  { id: 'firm-de-quotation-line', records: 'quotation lines' },
  { id: 'firm-de-order', records: 'orders' },
  { id: 'firm-de-order-line', records: 'order lines' },
  { id: 'firm-de-work-report', records: 'work reports' },
  { id: 'firm-de-invoice', records: 'invoices' },
  { id: 'firm-de-payment', records: 'payments' },
  { id: 'firm-de-reminder', records: 'reminders' },
  { id: 'firm-de-turnover-month', records: 'turnover by month' },
  { id: 'firm-de-turnover-customer', records: 'turnover by customer' },
  { id: 'firm-de-turnover-group', records: 'turnover by article group' },
  { id: 'firm-de-contents', records: 'contents' },
] as const

export type DemoFormId = (typeof DEMO_FORMS)[number]['id']

/** The building services firms, by what their forms' ids begin with, and where each is. The German one's first, since its ids begin with the Swiss one's too. */
export const FIRM_FORMS = [
  { prefix: 'firm-de-', schema: 'firm_de', country: 'Germany' },
  { prefix: 'firm-', schema: 'firm', country: 'Switzerland' },
] as const
export type FirmForms = (typeof FIRM_FORMS)[number]

/** The firm a form is of, or undefined for one of the tenants'. */
export const firmOf = (id: DemoFormId): FirmForms | undefined => FIRM_FORMS.find(({ prefix }) => id.startsWith(prefix))

/** What one role may do on each form. */
export type FormGrants = Readonly<Record<DemoFormId, readonly PolicyOperation[]>>

export type DemoRole = 'clerk' | 'auditor' | 'bookkeeper' | 'bookkeeper-de'

/** What `given` grants, and nothing on every other form. */
const only = (given: Partial<FormGrants>): FormGrants => Object.fromEntries(DEMO_FORMS.map(({ id }) => [id, given[id] ?? []])) as unknown as FormGrants

/** What the bookkeeper of the firm in `country` may do: read the whole of it, take an order on to its invoice, and right its lines before that. */
const keepingBooks = (country: FirmForms['country']): FormGrants =>
  only(
    Object.fromEntries(
      DEMO_FORMS.filter(({ id }) => firmOf(id)?.country === country).map(({ id }) => [
        id,
        /-order(-line)?$/.test(id) ? (['read', 'update'] as const) : (['read'] as const),
      ]),
    ),
  )

/**
 * Each role's title and grants. A clerk does what each form offers -- the
 * customer form offers no update or delete and the order-line form no
 * delete, as the generator notes for this database -- and an auditor reads.
 * A firm's bookkeeper reads all of that firm, and nothing of the other's or
 * of the tenants'.
 */
export const ROLE_GRANTS: Readonly<Record<DemoRole, { title: string; may: FormGrants }>> = {
  clerk: {
    title: 'Order clerk',
    may: only({
      customer: ['read', 'create'],
      order: ['read', 'create', 'update', 'delete'],
      'order-line': ['read', 'create', 'update'],
      delivery: ['read', 'create', 'update', 'delete'],
    }),
  },
  auditor: {
    title: 'Auditor',
    may: only({ customer: ['read'], order: ['read'], 'order-line': ['read'], delivery: ['read'] }),
  },
  bookkeeper: {
    title: 'Bookkeeper',
    may: keepingBooks('Switzerland'),
  },
  'bookkeeper-de': {
    title: 'Bookkeeper',
    may: keepingBooks('Germany'),
  },
}

export interface Persona {
  /** The token's subject, and what the page's sign-in sends. */
  id: string
  name: string
  roles: readonly DemoRole[]
  tenant: Tenant
  /** What the page says this person may do: describeGrants of their role. */
  description: string
}

const VERBS = { create: 'adds', update: 'changes', delete: 'deletes' } as const
const WRITES = ['create', 'update', 'delete'] as const

/** "a", "a and b", "a, b and c". */
function listed(items: readonly string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${String(items.at(-1))}`
}

/**
 * The sentence for a role's grants in one tenant: what it reads, then each
 * set of changes with the records it makes them to, in DEMO_FORMS' order.
 */
export function describeGrants(title: string, may: FormGrants, tenant: Tenant): string {
  const others = TENANTS.filter((other) => other !== tenant).map((other) => `tenant ${String(other)}'s`)
  const read = DEMO_FORMS.filter((form) => may[form.id].includes('read')).map((form) => form.records)
  const changes = new Map<string, string[]>()
  for (const form of DEMO_FORMS) {
    const verbs = WRITES.filter((operation) => may[form.id].includes(operation)).map((operation) => VERBS[operation])
    if (verbs.length > 0) changes.set(listed(verbs), [...(changes.get(listed(verbs)) ?? []), form.records])
  }
  // A firm's forms are said as what they are, a firm's books: named one by one, no sentence holds them.
  const firm = FIRM_FORMS.find((each) => DEMO_FORMS.filter(({ id }) => firmOf(id) === each).every(({ id }) => may[id].includes('read')))
  const clauses = [
    firm !== undefined
      ? "reads all of the firm's records, and nothing of anybody else's"
      : `reads tenant ${String(tenant)}'s ${listed(read)}, and nothing of ${listed(others)}`,
  ]
  for (const [verbs, records] of changes) clauses.push(`${verbs} ${listed(records)}`)
  if (changes.size === 0) clauses.push('changes nothing')
  return `${title} of ${firm === undefined ? `tenant ${String(tenant)}` : `a building services firm in ${firm.country}`}: ${clauses.join('; ')}.`
}

function persona(id: string, name: string, role: DemoRole, tenant: Tenant): Persona {
  return { id, name, roles: [role], tenant, description: describeGrants(ROLE_GRANTS[role].title, ROLE_GRANTS[role].may, tenant) }
}

/**
 * Two clerks, one per tenant, so isolation is something a visitor sees, an
 * auditor, so is a refused write, and the bookkeepers of two firms of their
 * own, one in Switzerland and one in Germany, whose orders and invoices
 * Formancy Report prints on its page (0215, 0222).
 */
export const PERSONAS: readonly Persona[] = [
  persona('clara', 'Clara', 'clerk', 1),
  persona('otto', 'Otto', 'clerk', 2),
  persona('vera', 'Vera', 'auditor', 1),
  persona('nora', 'Nora', 'bookkeeper', 1),
  persona('jonas', 'Jonas', 'bookkeeper-de', 1),
]
