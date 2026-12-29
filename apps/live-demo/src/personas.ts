/*
 * The people a visitor signs in as, and what each may do.
 *
 * ROLE_GRANTS is the one statement of it. image/forms.ts derives each
 * form's policy operations from it, the server refuses a grant a form does
 * not offer when the image's build publishes (validatePolicy), and
 * image/publish.integration.test.ts reads each persona's menu back from the
 * real server against it. The sentence the page shows for a persona is
 * derived from it here, in each language from the same grants (0244), so the
 * page cannot say a persona does what the policy does not grant.
 *
 * Names after the getting-started guide's clerks, no surnames. No
 * administrator: the running container has no administrator's plane.
 */
import type { PolicyOperation } from '@formancy/data-core'
import { TENANTS } from './data/model.js'
import type { Tenant } from './data/model.js'
import type { DemoLanguage } from './language.js'

/** The forms the image publishes, by id, in the order a sentence names them, with what each language calls their records. */
export const DEMO_FORMS = [
  { id: 'customer', records: { en: 'customers', de: 'Kunden' } },
  { id: 'order', records: { en: 'orders', de: 'Aufträge' } },
  { id: 'order-line', records: { en: 'order lines', de: 'Auftragspositionen' } },
  { id: 'delivery', records: { en: 'deliveries', de: 'Lieferungen' } },
  // The Swiss building services firm's (0215), which has no tenants.
  { id: 'firm-customer', records: { en: 'customers', de: 'Kunden' } },
  { id: 'firm-installation', records: { en: 'installations', de: 'Anlagen' } },
  { id: 'firm-article', records: { en: 'articles', de: 'Artikel' } },
  { id: 'firm-quotation', records: { en: 'quotations', de: 'Offerten' } },
  { id: 'firm-quotation-line', records: { en: 'quotation lines', de: 'Offertpositionen' } },
  { id: 'firm-order', records: { en: 'orders', de: 'Aufträge' } },
  { id: 'firm-order-line', records: { en: 'order lines', de: 'Auftragspositionen' } },
  { id: 'firm-work-report', records: { en: 'work reports', de: 'Arbeitsrapporte' } },
  { id: 'firm-invoice', records: { en: 'invoices', de: 'Rechnungen' } },
  { id: 'firm-payment', records: { en: 'payments', de: 'Zahlungen' } },
  { id: 'firm-reminder', records: { en: 'reminders', de: 'Mahnungen' } },
  { id: 'firm-turnover-month', records: { en: 'turnover by month', de: 'Umsatz je Monat' } },
  { id: 'firm-turnover-customer', records: { en: 'turnover by customer', de: 'Umsatz je Kunde' } },
  { id: 'firm-turnover-group', records: { en: 'turnover by article group', de: 'Umsatz je Artikelgruppe' } },
  { id: 'firm-contents', records: { en: 'contents', de: 'Datenbestand' } },
  // The German one's (0222), of the same tables.
  { id: 'firm-de-customer', records: { en: 'customers', de: 'Kunden' } },
  { id: 'firm-de-installation', records: { en: 'installations', de: 'Anlagen' } },
  { id: 'firm-de-article', records: { en: 'articles', de: 'Artikel' } },
  { id: 'firm-de-quotation', records: { en: 'quotations', de: 'Angebote' } },
  { id: 'firm-de-quotation-line', records: { en: 'quotation lines', de: 'Angebotspositionen' } },
  { id: 'firm-de-order', records: { en: 'orders', de: 'Aufträge' } },
  { id: 'firm-de-order-line', records: { en: 'order lines', de: 'Auftragspositionen' } },
  { id: 'firm-de-work-report', records: { en: 'work reports', de: 'Arbeitsberichte' } },
  { id: 'firm-de-invoice', records: { en: 'invoices', de: 'Rechnungen' } },
  { id: 'firm-de-payment', records: { en: 'payments', de: 'Zahlungen' } },
  { id: 'firm-de-reminder', records: { en: 'reminders', de: 'Mahnungen' } },
  { id: 'firm-de-turnover-month', records: { en: 'turnover by month', de: 'Umsatz je Monat' } },
  { id: 'firm-de-turnover-customer', records: { en: 'turnover by customer', de: 'Umsatz je Kunde' } },
  { id: 'firm-de-turnover-group', records: { en: 'turnover by article group', de: 'Umsatz je Artikelgruppe' } },
  { id: 'firm-de-contents', records: { en: 'contents', de: 'Datenbestand' } },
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
export const ROLE_GRANTS: Readonly<Record<DemoRole, { title: Readonly<Record<DemoLanguage, string>>; may: FormGrants }>> = {
  clerk: {
    title: { en: 'Order clerk', de: 'Auftragsbearbeitung' },
    may: only({
      customer: ['read', 'create'],
      order: ['read', 'create', 'update', 'delete'],
      'order-line': ['read', 'create', 'update'],
      delivery: ['read', 'create', 'update', 'delete'],
    }),
  },
  auditor: {
    title: { en: 'Auditor', de: 'Revision' },
    may: only({ customer: ['read'], order: ['read'], 'order-line': ['read'], delivery: ['read'] }),
  },
  bookkeeper: {
    title: { en: 'Bookkeeper', de: 'Buchhaltung' },
    may: keepingBooks('Switzerland'),
  },
  'bookkeeper-de': {
    title: { en: 'Bookkeeper', de: 'Buchhaltung' },
    may: keepingBooks('Germany'),
  },
}

export interface Persona {
  /** The token's subject, and what the page's sign-in sends. */
  id: string
  name: string
  /** Their one role, which the token carries as a list of it. */
  role: DemoRole
  roles: readonly DemoRole[]
  tenant: Tenant
  /** What the page says this person may do, in English: `describedIn` says it in another language. */
  description: string
}

const WRITES = ['create', 'update', 'delete'] as const
type Write = (typeof WRITES)[number]
type DemoForm = (typeof DEMO_FORMS)[number]

/** What a role's grants come to, for a sentence in any language to say. */
interface Granted {
  /** The firm it reads every form of, which a sentence says as what it is, a firm's books: named one by one, no sentence holds them. */
  firm: FirmForms | undefined
  reads: readonly DemoForm[]
  /** Each set of changes with the forms it may make them on, in DEMO_FORMS' order. */
  changes: ReadonlyArray<{ writes: readonly Write[]; forms: readonly DemoForm[] }>
}

function grantedBy(may: FormGrants): Granted {
  const changes = new Map<string, { writes: Write[]; forms: DemoForm[] }>()
  for (const form of DEMO_FORMS) {
    const writes = WRITES.filter((operation) => may[form.id].includes(operation))
    if (writes.length > 0) changes.set(writes.join(), { writes, forms: [...(changes.get(writes.join())?.forms ?? []), form] })
  }
  return {
    firm: FIRM_FORMS.find((each) => DEMO_FORMS.filter(({ id }) => firmOf(id) === each).every(({ id }) => may[id].includes('read'))),
    reads: DEMO_FORMS.filter((form) => may[form.id].includes('read')),
    changes: [...changes.values()],
  }
}

/** "a", "a and b", "a, b and c", with the language's own `and`, or its "or". */
export function listed(items: readonly string[], and: string): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} ${and} ${String(items.at(-1))}`
}

const others = (tenant: Tenant): Tenant[] => TENANTS.filter((other) => other !== tenant)

function inEnglish(title: string, { firm, reads, changes }: Granted, tenant: Tenant): string {
  const verbs = { create: 'adds', update: 'changes', delete: 'deletes' }
  const all = (items: readonly string[]): string => listed(items, 'and')
  const records = (forms: readonly DemoForm[]): string => all(forms.map((form) => form.records.en))
  const clauses = [
    firm !== undefined
      ? "reads all of the firm's records, and nothing of anybody else's"
      : `reads tenant ${String(tenant)}'s ${records(reads)}, and nothing of ${all(others(tenant).map((other) => `tenant ${String(other)}'s`))}`,
    ...changes.map(({ writes, forms }) => `${all(writes.map((write) => verbs[write]))} ${records(forms)}`),
    ...(changes.length === 0 ? ['changes nothing'] : []),
  ]
  return `${title} of ${firm === undefined ? `tenant ${String(tenant)}` : `a building services firm in ${firm.country}`}: ${clauses.join('; ')}.`
}

/** Said of a department and not of a person, whose gender the demo does not say: `title` is one, "Buchhaltung". */
function inGerman(title: string, { firm, reads, changes }: Granted, tenant: Tenant): string {
  const verbs = { create: 'erfasst', update: 'ändert', delete: 'löscht' }
  const where = { Germany: 'in Deutschland', Switzerland: 'in der Schweiz' }
  const all = (items: readonly string[]): string => listed(items, 'und')
  const records = (forms: readonly DemoForm[]): string => all(forms.map((form) => form.records.de))
  const clauses = [
    firm !== undefined
      ? 'sieht alle Datensätze der Firma und nichts von anderen'
      : `sieht die ${records(reads)} von Mandant ${String(tenant)} und nichts von ${all(others(tenant).map((other) => `Mandant ${String(other)}`))}`,
    ...changes.map(({ writes, forms }) => `${all(writes.map((write) => verbs[write]))} ${records(forms)}`),
    ...(changes.length === 0 ? ['ändert nichts'] : []),
  ]
  return `${title} ${firm === undefined ? `bei Mandant ${String(tenant)}` : `einer Haustechnikfirma ${where[firm.country]}`}: ${clauses.join('; ')}.`
}

const SAID = { en: inEnglish, de: inGerman } as const satisfies Record<DemoLanguage, unknown>

/**
 * The sentence for a role's grants in one tenant: what it reads, then each
 * set of changes with the records it makes them to, in DEMO_FORMS' order.
 * Each language's is written whole, over the same grants.
 */
export function describeGrants(title: string, may: FormGrants, tenant: Tenant, language: DemoLanguage = 'en'): string {
  return SAID[language](title, grantedBy(may), tenant)
}

/** What the page says `role` may do in `tenant`. */
const described = (role: DemoRole, tenant: Tenant, language: DemoLanguage): string =>
  describeGrants(ROLE_GRANTS[role].title[language], ROLE_GRANTS[role].may, tenant, language)

function persona(id: string, name: string, role: DemoRole, tenant: Tenant): Persona {
  return { id, name, role, roles: [role], tenant, description: described(role, tenant, 'en') }
}

/** What the page says `persona` may do, in `language`: describeGrants of their role. */
export const describedIn = (persona: Persona, language: DemoLanguage): string => described(persona.role, persona.tenant, language)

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
