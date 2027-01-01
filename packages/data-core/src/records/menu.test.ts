import { describe, expect, test } from 'vitest'
import { generateForm } from '../generate/generate.js'
import type { FormBindings } from '../generate/types.js'
import type { MetadataSnapshot, ObjectMeta } from '../metadata.js'
import { createSnapshot } from '../snapshot.js'
import type { FormPolicy, PolicyContext } from '../policy/types.js'
import { formMenu, grantedOperations, lookupOpens, menuForm } from './menu.js'
import type { MenuBundle } from './menu.js'
import {
  actor,
  AUDITOR,
  CLERK,
  CLERK_RW,
  companyForm,
  CUSTOMER_POLICY,
  customerForm,
  fk,
  INTAKE,
  LINE_POLICY,
  lineForm,
  MS_FACTS,
  ORDER_POLICY,
  orderForm,
  PG,
  sales,
  sectioned,
  snapshot,
  TENANT,
  togetherOn,
} from './test-support.js'
import { customers, defaultedNumber, noted, notes } from './test-together.js'

/*
 * The forms a person's menu names, and the children under each (0045): the
 * policy's decision, from the published bundles alone, asking no database.
 * Which lookups make a child at all is `childFields`' (children.test.ts);
 * what is under test here is who is told of a form or a child.
 */

const bundle = (id: string, title: string, source: MetadataSnapshot, bindings: FormBindings, policy: FormPolicy, connection = 'erp'): MenuBundle => ({
  id,
  title,
  connection,
  snapshot: source,
  bindings,
  policy,
})
/** The menu as the route makes it: each bundle read alone for this person, then compared. */
const menuOf = (bundles: readonly MenuBundle[], context: PolicyContext) => formMenu(bundles.map((entry) => menuForm(entry, context)))

/** The fixture's employees, each managed by another, and a policy that keeps them to their tenant. */
const MANAGED = snapshot('postgres', (objects) => {
  ;(objects.find((object) => object.ref.name === 'employee') as ObjectMeta).foreignKeys.push(fk('fk_employee_manager', ['manager_id'], 'employee', ['id']))
})
const EMPLOYEE = generateForm(MANAGED, {
  connection: 'erp',
  root: sales('employee'),
  formId: 'sales-employee',
  title: 'Employee',
  lookups: [{ foreignKey: 'fk_employee_manager', display: ['name'] }],
}).bindings
const EMPLOYEE_POLICY: FormPolicy = {
  version: 1,
  operations: { read: ['clerk'], create: [], update: [] },
  fields: { id: CLERK_RW, tenant_id: { read: ['clerk'], write: [] }, name: CLERK_RW, employee: CLERK_RW },
  rowFilters: TENANT,
  lookups: { employee: TENANT },
}

const ORDER = bundle('order', 'Order', PG, orderForm(PG).bindings, ORDER_POLICY)
const LINES = bundle('order-line', 'Order line', PG, lineForm(PG).bindings, LINE_POLICY)
const EMPLOYEES = bundle('employee', 'Employee', MANAGED, EMPLOYEE, EMPLOYEE_POLICY)

describe('grantedOperations', () => {
  // What the policy grants this person and the form offers as published, in
  // one order: the part of `GET /v1/forms/:id`'s answer that asks no
  // database, which the menu says too, so the two cannot disagree on it.
  test('is what the policy grants of what the form offers, in read, create, update order', () => {
    expect(grantedOperations(ORDER.bindings, ORDER_POLICY, CLERK, PG)).toEqual(['read', 'create', 'update'])
    expect(grantedOperations(ORDER.bindings, ORDER_POLICY, AUDITOR, PG)).toEqual(['read'])
    expect(grantedOperations(ORDER.bindings, ORDER_POLICY, INTAKE, PG)).toEqual(['create'])
    // Without a confirmed version column the form offers no update, whoever the policy grants it.
    expect(grantedOperations(orderForm(PG, false).bindings, ORDER_POLICY, CLERK, PG)).toEqual(['read', 'create'])
    // A row filter whose attribute the context lacks scopes nothing, so it grants nothing (0011).
    expect(grantedOperations(ORDER.bindings, ORDER_POLICY, actor(['clerk'], {}), PG)).toEqual([])
  })

  // Every form published before 0050 says nothing of delete in its
  // bindings, and offers none, by `offers()`: read as "anything but false",
  // as the form route read every flag before, a policy granting delete
  // would put delete on such a form's menu (watched failing that way). One
  // that offers it lists it last.
  test('lists delete only where the bindings say they offer it, after update', () => {
    const deleting: FormPolicy = { ...ORDER_POLICY, operations: { ...ORDER_POLICY.operations, delete: ['clerk'] } }
    const { delete: _delete, ...unsaid } = ORDER.bindings.operations
    expect(grantedOperations({ ...ORDER.bindings, operations: unsaid }, deleting, CLERK, PG)).toEqual(['read', 'create', 'update'])
    expect(grantedOperations(orderForm(MS_FACTS).bindings, deleting, CLERK, MS_FACTS)).toEqual(['read', 'create', 'update', 'delete'])
    expect(grantedOperations(orderForm(MS_FACTS).bindings, deleting, AUDITOR, MS_FACTS)).toEqual(['read'])
  })

  // A stored form whose delete a reached table's row security refuses is
  // still served: read, create and update stay, and delete is not offered
  // (0256). Watched failing with grantedOperations ignoring deleteProblems:
  // delete was listed.
  test('leaves delete out where the snapshot cannot vouch for it, and keeps the other operations', () => {
    const deleting: FormPolicy = {
      ...ORDER_POLICY,
      operations: { ...ORDER_POLICY.operations, delete: ['clerk'] },
      cascades: [{ table: sales('order_line'), foreignKey: 'fk_order_line_order', onDelete: 'cascade' }],
    }
    const cascading = snapshot('sqlserver', (objects) => {
      const key = objects.find((object) => object.ref.name === 'order_line')?.foreignKeys.find((candidate) => candidate.name === 'fk_order_line_order')
      if (key !== undefined) key.onDelete = 'cascade'
      const line = objects.find((object) => object.ref.name === 'order_line')
      if (line !== undefined) line.rowSecurity = 'applies'
    })
    expect(grantedOperations(orderForm(cascading).bindings, deleting, CLERK, cascading)).toEqual(['read', 'create', 'update'])
  })

  // A stored form that grants update to a role that may not read stays
  // served (0257). Update is not offered to a person who may not read;
  // a person whose roles together read and update is offered both.
  // Watched failing with update offered to a person who may not read.
  test('leaves update out for a person who may not read, and keeps it when another of their roles reads', () => {
    const split: FormPolicy = {
      ...ORDER_POLICY,
      operations: { read: ['clerk'], create: ['clerk'], update: ['editor'] },
    }
    expect(grantedOperations(ORDER.bindings, split, actor(['editor']), PG)).toEqual([])
    expect(grantedOperations(ORDER.bindings, split, CLERK, PG)).toEqual(['read', 'create'])
    expect(grantedOperations(ORDER.bindings, split, actor(['clerk', 'editor']), PG)).toEqual(['read', 'create', 'update'])
  })
})

describe('formMenu over menuForm', () => {
  // The menu opens grids, and a grid reads: a form is named when its policy
  // lets this person read, and otherwise not at all -- an intake clerk who
  // may only create orders, a clerk with no tenant, a stranger. In the
  // store's codepoint order whatever order the bundles came in, each with
  // its title and the operations `GET /v1/forms/:id` would start from.
  // Watched failing with every form named, whatever the policy.
  test('names only the forms the person may read, in codepoint order', () => {
    const forms = [LINES, ORDER, EMPLOYEES]
    expect(menuOf(forms, CLERK).forms.map(({ id, title, operations }) => ({ id, title, operations }))).toEqual([
      { id: 'employee', title: 'Employee', operations: ['read'] },
      { id: 'order', title: 'Order', operations: ['read', 'create', 'update'] },
      { id: 'order-line', title: 'Order line', operations: ['read', 'create', 'update'] },
    ])
    expect(menuOf(forms, INTAKE)).toEqual({ forms: [] })
    expect(menuOf(forms, actor(['clerk'], {}))).toEqual({ forms: [] })
    expect(menuOf(forms, actor([]))).toEqual({ forms: [] })
    expect(menuOf(forms, AUDITOR).forms.map((entry) => entry.id)).toEqual(['order', 'order-line'])
  })

  // Each form names the group a list of forms puts it under (0143), from
  // its bundle alone: the presentation's, or `null` where it cleared it,
  // or the root schema's name in words where it says nothing -- as a
  // bundle published before groups, or one with no presentation, says --
  // so no form is listed apart from its schema's others for want of a
  // word. Watched failing with the presentation's group read alone: the
  // employees, which said nothing, were in no group.
  test('names the group each form is listed under, the root schema’s in words unless its presentation says otherwise', () => {
    const menu = menuOf([{ ...ORDER, group: 'Orders' }, { ...LINES, group: null }, EMPLOYEES], CLERK)
    expect(menu.forms.map(({ id, group }) => ({ id, group }))).toEqual([
      { id: 'employee', group: 'Sales' },
      { id: 'order', group: 'Orders' },
      { id: 'order-line', group: null },
    ])
  })

  // The engine's own default schema names no group (0143), and which
  // schema that is is the bundle's engine's: public on PostgreSQL, dbo on
  // SQL Server, each worded as any other on the other engine. Watched
  // failing with the engine fixed to PostgreSQL: dbo on SQL Server was
  // "Dbo".
  test('lists a form over its engine’s own default schema under no group', () => {
    const over = (id: string, kind: 'postgres' | 'sqlserver', schema: string): MenuBundle => {
      const { fingerprint: _, ...contents } = JSON.parse(
        JSON.stringify(snapshot(kind)).replaceAll('"schema":"sales"', `"schema":"${schema}"`),
      ) as MetadataSnapshot
      const source = createSnapshot({ ...contents, scope: { schemas: [schema] } })
      const { bindings } = generateForm(source, { connection: 'erp', root: { schema, name: 'employee' }, formId: id, title: 'Employee', lookups: [] })
      return bundle(id, 'Employee', source, bindings, EMPLOYEE_POLICY)
    }
    const forms = [over('a', 'postgres', 'public'), over('b', 'sqlserver', 'dbo'), over('c', 'postgres', 'dbo'), over('d', 'sqlserver', 'public')]
    expect(menuOf(forms, CLERK).forms.map(({ id, group }) => ({ id, group }))).toEqual([
      { id: 'a', group: null },
      { id: 'b', group: null },
      { id: 'c', group: 'Dbo' },
      { id: 'd', group: 'Public' },
    ])
  })

  // An order's lines are its children for the clerk, who may list them and
  // read the field that names the order; the line form is in the menu by
  // itself too. The employee form is its own child through its manager, and
  // the order form a child of the employee through who created it.
  test('names a child under each parent whose token its listed field holds', () => {
    const menu = menuOf([ORDER, LINES, EMPLOYEES], CLERK)
    expect(Object.fromEntries(menu.forms.map((entry) => [entry.id, entry.children]))).toEqual({
      employee: [
        { form: 'employee', field: 'employee', one: false, when: null },
        { form: 'order', field: 'employee', one: false, when: null },
      ],
      order: [{ form: 'order-line', field: 'order', one: false, when: null }],
      'order-line': [],
    })
  })

  // A child is a grid under its parent, so it is named only where that grid
  // would be served: the child form is in this person's menu, its list is
  // available to them (`listable`, which the list route asks), and they may
  // read the field the parent narrows it by (`planList`'s rule for a
  // parent). The auditor may read orders and lines, but not the lines' key,
  // so no line list is theirs. A line form published before `through` lists
  // nobody its lines. A clerk who may not read who created an order gets
  // the order form in the menu and not under the employee. Watched failing
  // with `listable` replaced by the readable fields: the unscoped line form
  // was named under the order; and with no check at all, the auditor's
  // lines were.
  test('names a child only when this person may list it and read its field', () => {
    expect(menuOf([ORDER, LINES], AUDITOR).forms.find((entry) => entry.id === 'order')?.children).toEqual([])

    const { through: _through, ...unscoped } = LINE_POLICY
    const before = bundle('order-line', 'Order line', PG, lineForm(PG).bindings, unscoped)
    const menu = menuOf([ORDER, before], CLERK)
    expect(menu.forms.map((entry) => entry.id)).toEqual(['order', 'order-line'])
    expect(menu.forms.find((entry) => entry.id === 'order')?.children).toEqual([])

    const hidden = bundle('order', 'Order', PG, orderForm(PG).bindings, {
      ...ORDER_POLICY,
      fields: { ...ORDER_POLICY.fields, employee: { read: [], write: ['clerk'] } },
    })
    expect(menuOf([EMPLOYEES, hidden], CLERK).forms.find((entry) => entry.id === 'employee')?.children).toEqual([
      { form: 'employee', field: 'employee', one: false, when: null },
    ])
  })

  // A child the person may not read is not named under anything: the menu
  // says nothing about a form the policy keeps from them.
  test('never names a child the person may not read', () => {
    const managersOnly = bundle('order-line', 'Order line', PG, lineForm(PG).bindings, {
      ...LINE_POLICY,
      operations: { read: ['manager'], create: [], update: [] },
    })
    const menu = menuOf([ORDER, managersOnly], CLERK)
    expect(menu).toEqual({ forms: [{ id: 'order', title: 'Order', group: 'Sales', operations: ['read', 'create', 'update'], children: [] }] })
  })

  // A table of the same name on another connection is another table, and
  // its rows are nobody's children here.
  test('names no child on another connection', () => {
    const elsewhere = bundle('order-line', 'Order line', PG, lineForm(PG).bindings, LINE_POLICY, 'archive')
    expect(menuOf([ORDER, elsewhere], CLERK).forms.find((entry) => entry.id === 'order')?.children).toEqual([])
  })
})

describe('a section under its parent (0109)', () => {
  const SECTIONED = sectioned('postgres')
  const CUSTOMER_FIELDS = { ...CUSTOMER_POLICY.fields, kind: CLERK_RW }
  // Generated without a version column, the customer form offers no update.
  const READ_CREATE = { read: ['clerk'], create: ['clerk'], update: [] }
  const CUSTOMERS = bundle('customer', 'Customer', SECTIONED, customerForm(SECTIONED).bindings, {
    ...CUSTOMER_POLICY,
    operations: READ_CREATE,
    fields: CUSTOMER_FIELDS,
  })
  const COMPANY_POLICY: FormPolicy = {
    version: 1,
    operations: READ_CREATE,
    fields: { customer: CLERK_RW, vat_no: CLERK_RW, rating: CLERK_RW },
    rowFilters: [],
    lookups: { customer: TENANT },
    through: ['customer'],
  }
  const company = (section?: Parameters<typeof companyForm>[1]) =>
    bundle('company', 'Company', SECTIONED, companyForm(SECTIONED, section).bindings, COMPANY_POLICY)

  // The child of a section's lookup is one form under the record, shown
  // while the parent's answer is the condition's -- the column's value as
  // the parent's own field holds it, so a page compares like with like.
  test("is one form under the record, shown by the parent's field and answer", () => {
    const children = (bundles: MenuBundle[], context = CLERK) => menuOf(bundles, context).forms.find((entry) => entry.id === 'customer')?.children
    expect(children([CUSTOMERS, company()])).toEqual([{ form: 'company', field: 'customer', one: true, when: { field: 'kind', equals: 'company' } }])
    expect(children([CUSTOMERS, company({ when: null })])).toEqual([{ form: 'company', field: 'customer', one: true, when: null }])
    expect(children([CUSTOMERS, company(null)])).toEqual([{ form: 'company', field: 'customer', one: false, when: null }])
  })

  // A yes/no is the parent's answer as its control holds it, and a whole
  // number its number: the page compares with `===`. Watched failing with
  // the condition sent as its canonical text: customer_no's 1001 went as
  // the text "1001", which the record's number never equals.
  test("compares the parent's answer as its control holds a yes/no and a whole number", () => {
    const withFlag = sectioned('postgres', (objects) => {
      ;(objects.find((object) => object.ref.name === 'customer') as ObjectMeta).columns.push({
        ...(objects.find((object) => object.ref.name === 'customer') as ObjectMeta).columns[0],
        name: 'is_company',
        ordinal: 9,
        databaseType: 'boolean',
        type: { kind: 'boolean' },
        nullable: true,
      } as ObjectMeta['columns'][number])
    })
    const flagged = bundle('customer', 'Customer', withFlag, customerForm(withFlag).bindings, {
      ...CUSTOMER_POLICY,
      operations: READ_CREATE,
      fields: { ...CUSTOMER_FIELDS, is_company: CLERK_RW },
    })
    const flaggedCompany = bundle(
      'company',
      'Company',
      withFlag,
      companyForm(withFlag, { when: { column: 'is_company', value: 'true' } }).bindings,
      COMPANY_POLICY,
    )
    expect(menuOf([flagged, flaggedCompany], CLERK).forms.find((entry) => entry.id === 'customer')?.children).toEqual([
      { form: 'company', field: 'customer', one: true, when: { field: 'is_company', equals: 'true' } },
    ])
    const numbered = bundle(
      'company',
      'Company',
      SECTIONED,
      companyForm(SECTIONED, { when: { column: 'customer_no', value: '1001' } }).bindings,
      COMPANY_POLICY,
    )
    expect(menuOf([CUSTOMERS, numbered], CLERK).forms.find((entry) => entry.id === 'customer')?.children).toEqual([
      { form: 'company', field: 'customer', one: true, when: { field: 'customer_no', equals: 1001 } },
    ])
  })

  // What a page shows is never a permission: a person the parent's policy
  // does not let read the condition's field sees the section always, as
  // its own policy lets them, rather than never. Watched failing with the
  // condition kept for them: a field they may not read named in the menu.
  test('is shown always to a person who may not read the condition', () => {
    const hidden = bundle('customer', 'Customer', SECTIONED, customerForm(SECTIONED).bindings, {
      ...CUSTOMER_POLICY,
      operations: READ_CREATE,
      fields: { ...CUSTOMER_FIELDS, kind: { read: [], write: [] } },
    })
    expect(menuOf([hidden, company()], CLERK).forms.find((entry) => entry.id === 'customer')?.children).toEqual([
      { form: 'company', field: 'customer', one: true, when: null },
    ])
  })
})

describe('a record whose rows are saved with it (0155)', () => {
  const lines = (policy: FormPolicy = LINE_POLICY, bounds = { min: 1, max: 3 }, connection = 'erp') =>
    bundle('order-line', 'Order line', PG, togetherOn(lineForm(PG).bindings, 'order', bounds), policy, connection)
  const operationsOf = (bundles: readonly MenuBundle[], context: PolicyContext = CLERK) =>
    Object.fromEntries(menuOf(bundles, context).forms.map((entry) => [entry.id, entry.operations]))

  // An order that must hold a line is created with its lines, in one
  // save, so the menu offers its create only to a person who could make
  // that save: one the line form is a child of the order for, who may
  // create its rows in a save. Not to a clerk whose line policy keeps
  // creating lines to managers, nor to one who may not read the lines at
  // all -- a bound applies to everyone, so a child they cannot see still
  // requires rows. A min of 0, or lines on another connection, require
  // nothing. The line form itself never offers create alone. Watched
  // failing with the menu asking nothing of together children: every
  // clerk was offered the order's create.
  test('leaves out the create of a record whose rows are required exactly where the person could not make the save', () => {
    expect(operationsOf([ORDER, lines()])).toEqual({ order: ['read', 'create', 'update'], 'order-line': ['read', 'update'] })
    const managersCreate = lines({ ...LINE_POLICY, operations: { ...LINE_POLICY.operations, create: ['manager'] } })
    expect(operationsOf([ORDER, managersCreate])).toEqual({ order: ['read', 'update'], 'order-line': ['read', 'update'] })
    // Clerks may create lines and not read them: no tab of lines is theirs to add them in.
    const managersRead = lines({ ...LINE_POLICY, operations: { read: ['manager'], create: ['clerk'], update: [] } })
    expect(operationsOf([ORDER, managersRead])).toEqual({ order: ['read', 'update'] })
    expect(operationsOf([ORDER, lines(LINE_POLICY, { min: 0, max: 3 })])).toEqual({ order: ['read', 'create', 'update'], 'order-line': ['read', 'update'] })
    expect(operationsOf([ORDER, lines(LINE_POLICY, { min: 1, max: 3 }, 'archive')])).toEqual({
      order: ['read', 'create', 'update'],
      'order-line': ['read', 'update'],
    })
  })

  // A customer whose number the database fills by a default that can
  // repeat has a key no save can know before its notes' statements, so the
  // planner refuses every save that creates one with notes, and the menu
  // offers no create of it while notes are required; with the number
  // typed, it offers one. Watched failing with the key unasked: the
  // defaulted customer's create was offered.
  test('leaves out the create of a record whose key a save of its rows could not know', () => {
    const of = (source: MetadataSnapshot) => {
      const parent = customers(source)
      const child = notes(source)
      return operationsOf([
        bundle('customer', 'Customer', source, parent.bindings, parent.policy),
        bundle('notes', 'Note', source, child.bindings, child.policy),
      ])
    }
    expect(of(noted())).toEqual({ customer: ['read', 'create'], notes: ['read'] })
    expect(of(noted(defaultedNumber))).toEqual({ customer: ['read'], notes: ['read'] })
  })

  // The child under its record says it is saved with it, with its bounds
  // and what this person may do with its rows in a save, so a page draws
  // the tab's Add and Remove from the server's word; any other child says
  // nothing, so it reads as every child before 0155 did. On PostgreSQL the
  // order's version column is moved by the save itself, so a saved order's
  // rows may be saved; a clerk whose line policy grants no delete is
  // offered none. Watched failing with the child's `TogetherChild` left
  // off the menu: the line child carried no `together`.
  test('names a together child with its bounds and what this person may do with its rows in a save', () => {
    const children = (bundles: readonly MenuBundle[]) => menuOf(bundles, CLERK).forms.find((entry) => entry.id === 'order')?.children
    expect(children([ORDER, lines()])).toEqual([
      {
        form: 'order-line',
        field: 'order',
        one: false,
        when: null,
        together: { min: 1, max: 3, created: { create: true }, saved: { create: true, update: true, delete: false } },
      },
    ])
    expect(children([ORDER, LINES])).toEqual([{ form: 'order-line', field: 'order', one: false, when: null }])
  })
})

describe('the forms a lookup opens its record in (0140)', () => {
  /** What `GET /v1/forms/:id` says of `open` for this person: every bundle read alone, as the menu reads them, then matched against its lookups. */
  const opensOf = (open: MenuBundle, bundles: readonly MenuBundle[], context: PolicyContext) =>
    lookupOpens(
      open,
      context,
      bundles.map((entry) => menuForm(entry, context)),
    )
  const STAFF = bundle('order-staff', 'Orders for staff', PG, orderForm(PG).bindings, ORDER_POLICY)

  // A lookup's record opens in every form this person may read whose root
  // is the lookup's target, keyed by what its foreign key references --
  // the rule that makes a child, read the other way (childFields): a
  // line's order in both order forms, in codepoint order; an order's
  // employee in the employee form; an employee's manager in the employee
  // form itself. A lookup no form is over, the order's customer here, is
  // not named. Watched failing with every lookup named under no form, and
  // with the forms named in the order they came.
  test('names every form this person may read its record in, under each lookup', () => {
    const forms = [STAFF, ORDER, LINES, EMPLOYEES]
    expect(opensOf(LINES, forms, CLERK)).toEqual([
      {
        field: 'order',
        forms: [
          { id: 'order', title: 'Order' },
          { id: 'order-staff', title: 'Orders for staff' },
        ],
      },
    ])
    expect(opensOf(ORDER, forms, CLERK)).toEqual([{ field: 'employee', forms: [{ id: 'employee', title: 'Employee' }] }])
    expect(opensOf(EMPLOYEES, forms, CLERK)).toEqual([{ field: 'employee', forms: [{ id: 'employee', title: 'Employee' }] }])
  })

  // Nothing is said of a form the policy keeps from this person, nor of a
  // lookup they may not read, whose value a page never shows them; and a
  // table of the same name on another connection is another table. Watched
  // failing with the lookups the person may not read named too.
  test('names no form the person may not read, under no lookup they may not read', () => {
    const managersOnly = bundle('order', 'Order', PG, orderForm(PG).bindings, { ...ORDER_POLICY, operations: { read: ['manager'], create: [], update: [] } })
    expect(opensOf(LINES, [managersOnly, LINES], CLERK)).toEqual([])
    const hidden = bundle('order', 'Order', PG, orderForm(PG).bindings, {
      ...ORDER_POLICY,
      fields: { ...ORDER_POLICY.fields, employee: { read: [], write: ['clerk'] } },
    })
    expect(opensOf(hidden, [hidden, EMPLOYEES], CLERK)).toEqual([])
    const elsewhere = bundle('order', 'Order', PG, orderForm(PG).bindings, ORDER_POLICY, 'archive')
    expect(opensOf(LINES, [elsewhere, LINES], CLERK)).toEqual([])
  })
})
