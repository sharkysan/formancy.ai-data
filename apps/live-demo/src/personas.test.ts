import { describe, expect, test } from 'vitest'
import { TENANTS } from './data/model.js'
import { LANGUAGES } from './language.js'
import { DEMO_FORMS, describedIn, describeGrants, firmOf, PERSONAS, ROLE_GRANTS } from './personas.js'

/**
 * The people a visitor signs in as. What each may do is ROLE_GRANTS alone:
 * image/forms.ts grants exactly that in each form's policy, and
 * image/publish.integration.test.ts reads every persona's menu back from
 * the real server against it. The sentence the page shows is derived from
 * the same table here, so it cannot claim what the policy does not grant.
 */
describe('the personas', () => {
  // The sentence is what the page says; pinned here once, in full, so a
  // change to how it is derived is a change somebody reads.
  test("say what their role grants, in their tenant's words", () => {
    expect(PERSONAS.map(({ id, name, roles, tenant, description }) => ({ id, name, roles, tenant, description }))).toEqual([
      {
        id: 'clara',
        name: 'Clara',
        roles: ['clerk'],
        tenant: 1,
        description:
          "Order clerk of tenant 1: reads tenant 1's customers, orders, order lines and deliveries, and nothing of tenant 2's; adds customers; adds, changes and deletes orders and deliveries; adds and changes order lines.",
      },
      {
        id: 'otto',
        name: 'Otto',
        roles: ['clerk'],
        tenant: 2,
        description:
          "Order clerk of tenant 2: reads tenant 2's customers, orders, order lines and deliveries, and nothing of tenant 1's; adds customers; adds, changes and deletes orders and deliveries; adds and changes order lines.",
      },
      {
        id: 'vera',
        name: 'Vera',
        roles: ['auditor'],
        tenant: 1,
        description: "Auditor of tenant 1: reads tenant 1's customers, orders, order lines and deliveries, and nothing of tenant 2's; changes nothing.",
      },
      {
        id: 'nora',
        name: 'Nora',
        roles: ['bookkeeper'],
        tenant: 1,
        description:
          "Bookkeeper of a building services firm in Switzerland: reads all of the firm's records, and nothing of anybody else's; changes orders and order lines.",
      },
      {
        id: 'jonas',
        name: 'Jonas',
        roles: ['bookkeeper-de'],
        tenant: 1,
        description:
          "Bookkeeper of a building services firm in Germany: reads all of the firm's records, and nothing of anybody else's; changes orders and order lines.",
      },
    ])
  })

  // The same in German (0244), in full for the same reason: no clerk is a
  // "Bearbeiter" or a "Bearbeiterin", since the demo says of nobody which.
  test('say it in German', () => {
    expect(PERSONAS.map((persona) => describedIn(persona, 'de'))).toEqual([
      'Auftragsbearbeitung bei Mandant 1: sieht die Kunden, Aufträge, Auftragspositionen und Lieferungen von Mandant 1 und nichts von Mandant 2; erfasst Kunden; erfasst, ändert und löscht Aufträge und Lieferungen; erfasst und ändert Auftragspositionen.',
      'Auftragsbearbeitung bei Mandant 2: sieht die Kunden, Aufträge, Auftragspositionen und Lieferungen von Mandant 2 und nichts von Mandant 1; erfasst Kunden; erfasst, ändert und löscht Aufträge und Lieferungen; erfasst und ändert Auftragspositionen.',
      'Revision bei Mandant 1: sieht die Kunden, Aufträge, Auftragspositionen und Lieferungen von Mandant 1 und nichts von Mandant 2; ändert nichts.',
      'Buchhaltung einer Haustechnikfirma in der Schweiz: sieht alle Datensätze der Firma und nichts von anderen; ändert Aufträge und Auftragspositionen.',
      'Buchhaltung einer Haustechnikfirma in Deutschland: sieht alle Datensätze der Firma und nichts von anderen; ändert Aufträge und Auftragspositionen.',
    ])
    expect(PERSONAS.map((persona) => describedIn(persona, 'en'))).toEqual(PERSONAS.map(({ description }) => description))
  })

  // A sentence typed beside the table would go on saying "deletes order
  // lines" after the table stopped granting it. Derived, it cannot.
  test('describe what the table grants, not what they once did', () => {
    const may = { ...ROLE_GRANTS.clerk.may, delivery: ['read'] as const, customer: ['read', 'create', 'update'] as const }
    expect(describeGrants('Clerk', may, 2)).toBe(
      "Clerk of tenant 2: reads tenant 2's customers, orders, order lines and deliveries, and nothing of tenant 1's; adds and changes customers and order lines; adds, changes and deletes orders.",
    )
    expect(describeGrants('Reader', { ...ROLE_GRANTS.auditor.may, delivery: [] }, 1)).toBe(
      "Reader of tenant 1: reads tenant 1's customers, orders and order lines, and nothing of tenant 2's; changes nothing.",
    )
    expect(describeGrants('Büro', may, 2, 'de')).toBe(
      'Büro bei Mandant 2: sieht die Kunden, Aufträge, Auftragspositionen und Lieferungen von Mandant 2 und nichts von Mandant 1; erfasst und ändert Kunden und Auftragspositionen; erfasst, ändert und löscht Aufträge.',
    )
    expect(describeGrants('Büro', { ...ROLE_GRANTS.auditor.may, delivery: [] }, 1, 'de')).toBe(
      'Büro bei Mandant 1: sieht die Kunden, Aufträge und Auftragspositionen von Mandant 1 und nichts von Mandant 2; ändert nichts.',
    )
  })

  // One language promising what the policy does not grant is a sentence that
  // lies to its readers alone, and a pinned text says only what was read
  // once. So each sentence is asked: it names what a form holds exactly as
  // often as the table grants something on it, in every language.
  test.each(LANGUAGES)('promise in %s what the table grants, and nothing else', (language) => {
    for (const persona of PERSONAS) {
      const { may } = ROLE_GRANTS[persona.roles[0] as keyof typeof ROLE_GRANTS]
      const [, ...clauses] = describedIn(persona, language).split(/[:;] /)
      for (const operation of ['create', 'update', 'delete'] as const) {
        const verb = { en: { create: 'adds', update: 'changes', delete: 'deletes' }, de: { create: 'erfasst', update: 'ändert', delete: 'löscht' } }[language][
          operation
        ]
        const promised = clauses.filter((clause) => clause.includes(verb) && !/nothing|nichts/.test(clause)).join('; ')
        for (const form of DEMO_FORMS.filter(({ id }) => may[id].includes('read'))) {
          const named = new RegExp(`(?:^|[ ,;])${form.records[language]}(?=$|[,;.]| and | und )`).test(promised)
          expect([persona.id, operation, form.id, named]).toEqual([persona.id, operation, form.id, may[form.id].includes(operation)])
        }
      }
    }
  })

  // The ids of the German firm's forms begin as the Swiss one's do: taken
  // for them, Nora would read both firms' books, or Jonas neither.
  test('give each bookkeeper one firm’s forms, all of them, and none of the other’s', () => {
    const read = (role: 'bookkeeper' | 'bookkeeper-de') => DEMO_FORMS.filter(({ id }) => ROLE_GRANTS[role].may[id].length > 0).map(({ id }) => id)
    expect(read('bookkeeper-de')).toEqual(read('bookkeeper').map((id) => id.replace('firm-', 'firm-de-')))
    for (const role of ['bookkeeper', 'bookkeeper-de'] as const) expect(new Set(read(role).map((id) => firmOf(id)?.country)).size).toBe(1)
    expect(firmOf('order')).toBeUndefined()
  })

  // The menu names only forms a person may read, and a delete names the
  // version its person read (0050): a grant to change what one cannot read
  // would be a sentence on the page no grid ever shows.
  test('may change only what they may read', () => {
    const unread = Object.entries(ROLE_GRANTS).flatMap(([role, { may }]) =>
      DEMO_FORMS.filter((form) => may[form.id].length > 0 && !may[form.id].includes('read')).map((form) => `${role} on ${form.id}`),
    )
    expect(unread).toEqual([])
  })

  // Isolation is what the demo shows: each tenant has a clerk to show it
  // from, and every persona belongs to a tenant the data has.
  test('give each tenant a clerk, and each persona a tenant the data has', () => {
    for (const tenant of TENANTS) expect(PERSONAS.some((persona) => persona.tenant === tenant && persona.roles.includes('clerk'))).toBe(true)
    for (const persona of PERSONAS) expect(TENANTS).toContain(persona.tenant)
  })

  // The id is the token's subject and what the sign-in button posts: one
  // spelling, which nothing has to escape, and never two personas sharing it.
  test('have distinct ids in plain lower case', () => {
    const ids = PERSONAS.map((persona) => persona.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z]+$/)
  })

  // Every role a persona carries has a row in the table, which is what the
  // policy is derived from: a role with none would be granted nothing.
  test('carry only roles the table grants', () => {
    for (const persona of PERSONAS) for (const role of persona.roles) expect(Object.keys(ROLE_GRANTS)).toContain(role)
  })
})
