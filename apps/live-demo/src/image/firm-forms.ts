import { FIRM_FORMS } from '../personas.js'
import type { DemoFormId, FirmForms } from '../personas.js'
import type { DemoFormSpec, DemoLookup } from './forms.js'

/*
 * The building services firms' forms (0215, 0222): for each firm, one for
 * each of its tables a person looks into, over the schema deploy/demo/firm.sql
 * makes. A firm has no tenants, so every row of it is every reader's; what its
 * bookkeeper may do on each is personas.ts's ROLE_GRANTS. Its suppliers, its
 * staff and its article groups are named through the lookups and have no form.
 */

const over = (foreignKey: string, ...display: string[]): DemoLookup => ({ foreignKey, display, filter: [] })

/** What a form's id is without its firm: `order-line`. */
export type FirmFormName = Extract<DemoFormId, `firm-de-${string}`> extends `firm-de-${infer Name}` ? Name : never

/** One firm's forms, in DEMO_FORMS' order. */
function formsOf({ prefix, schema }: FirmForms): DemoFormSpec[] {
  /** A form that reads a table of the firm's, and what it names through its keys. */
  const reads = (name: FirmFormName, title: string, table: string, lookups: readonly DemoLookup[] = []): DemoFormSpec => ({
    id: `${prefix}${name}`,
    title,
    schema,
    table,
    lookups,
    pinned: [],
    rowFilters: [],
    cascades: [],
  })
  return [
    reads('customer', 'Customer', 'customer'),
    reads('installation', 'Installation', 'installation', [over('fk_installation_customer', 'name', 'city')]),
    reads('article', 'Article', 'article', [over('fk_article_group', 'name'), over('fk_article_supplier', 'name')]),
    reads('quotation', 'Quotation', 'quotation', [over('fk_quotation_customer', 'name', 'city')]),
    reads('quotation-line', 'Quotation line', 'quotation_line', [
      over('fk_quotation_line_quotation', 'id', 'quoted_on'),
      over('fk_quotation_line_article', 'name'),
    ]),
    {
      ...reads('order', 'Order', 'work_order', [
        over('fk_work_order_customer', 'name', 'city'),
        over('fk_work_order_installation', 'model'),
        over('fk_work_order_quotation', 'id', 'quoted_on'),
      ]),
      versionColumn: 'row_version',
      // What a bookkeeper opens the page for: work that is done and not billed.
      views: [
        { name: 'To invoice', column: 'status', value: 'done', sortBy: 'ordered_on', direction: 'asc', default: true },
        { name: 'Open', column: 'status', value: 'open', sortBy: 'ordered_on', direction: 'desc' },
        { name: 'Invoiced', column: 'status', value: 'invoiced', sortBy: 'ordered_on', direction: 'desc' },
      ],
      // Billed is billed: the invoice stands in the books from then on, and
      // the database refuses a change to its lines (firm.sql).
      states: {
        column: 'status',
        moves: [
          { from: 'open', to: 'done' },
          { from: 'done', to: 'invoiced' },
          { from: 'done', to: 'open' },
        ],
      },
    },
    {
      ...reads('order-line', 'Order line', 'work_order_line', [
        over('fk_work_order_line_order', 'id', 'ordered_on'),
        over('fk_work_order_line_article', 'name'),
      ]),
      versionColumn: 'row_version',
    },
    reads('work-report', 'Work report', 'work_report', [over('fk_work_report_order', 'id', 'ordered_on'), over('fk_work_report_employee', 'name')]),
    reads('invoice', 'Invoice', 'invoice', [over('fk_invoice_order', 'id', 'ordered_on'), over('fk_invoice_customer', 'name', 'city')]),
    reads('payment', 'Payment', 'payment', [over('fk_payment_invoice', 'invoice_no')]),
    reads('reminder', 'Reminder', 'reminder', [over('fk_reminder_invoice', 'invoice_no')]),
    reads('turnover-month', 'Turnover by month', 'turnover_month'),
    reads('turnover-customer', 'Turnover by customer', 'turnover_customer', [over('fk_turnover_customer_customer', 'name', 'city')]),
    reads('turnover-group', 'Turnover by article group', 'turnover_group', [over('fk_turnover_group_group', 'name')]),
    reads('contents', 'What the firm holds', 'contents'),
  ]
}

/** In DEMO_FORMS' order: the Swiss firm's, then the German one's. */
export const FIRM_FORM_SPECS: readonly DemoFormSpec[] = FIRM_FORMS.toReversed().flatMap(formsOf)
