import { firmOf } from '../personas.js'
import type { DemoFormId, FirmForms } from '../personas.js'
import type { FirmFormName } from './firm-forms.js'

/*
 * What the demo's forms are called in German (0244), in the words of an
 * office in Germany or Switzerland and short enough for a column's head.
 *
 * Each word is for what it names by what no language and no regeneration
 * changes: a field by its column, a lookup by its foreign key, an option by
 * the value it stores, a view by its published name. german.ts gives them to
 * the generated form, and refuses a form with a word that has none here.
 *
 * No ß: these are the form's words and are served as they stand, to a Swiss
 * reader too, for whom the page writes ss in its own alone.
 */

/** One form's words. */
export interface GermanWords {
  /** The form's title, and its first section's, which the generator calls after the table. */
  title: string
  /** Each field, by its column, or a lookup by its foreign key. */
  fields: Readonly<Record<string, string>>
  /**
   * What a column of listed values offers, each by the value, whose German is
   * read in a list and, where the column holds a state, on a button too:
   * "geliefert", and "Als geliefert markieren". So a participle is small.
   */
  options?: Readonly<Record<string, Readonly<Record<string, string>>>>
  views?: Readonly<Record<string, string>>
}

/** The section of what the database fills, on every form that has one. */
export const RECORD = 'Datensatz'

/** The group each schema's forms are listed under. A firm's bookkeeper sees one firm, so both are the firm. */
export const GROUPS: Readonly<Record<string, string>> = { sales: 'Verkauf', firm: 'Firma', firm_de: 'Firma' }

type SalesFormId = Exclude<DemoFormId, `firm-${string}`>

const SALES: Readonly<Record<SalesFormId, GermanWords>> = {
  customer: {
    title: 'Kunde',
    fields: {
      tenant_id: 'Mandant',
      customer_no: 'Kunden-Nr.',
      name: 'Name',
      fk_customer_country: 'Land',
      credit_limit: 'Kreditlimit',
      active: 'Aktiv',
      created_at: 'Erfasst am',
    },
  },
  order: {
    title: 'Auftrag',
    fields: {
      id: 'Nummer',
      fk_order_customer: 'Kunde',
      order_date: 'Auftragsdatum',
      status: 'Status',
      amount: 'Betrag',
      notes: 'Bemerkung',
      group: 'Gruppe',
      fk_order_created_by: 'Erfasst von',
      fk_order_approved_by: 'Freigegeben von',
    },
    options: { status: { draft: 'Entwurf', placed: 'bestellt', shipped: 'geliefert' } },
    views: { 'To ship': 'Zu liefern', Shipped: 'Geliefert', Drafts: 'Entwürfe' },
  },
  'order-line': {
    title: 'Auftragsposition',
    fields: { fk_order_line_order: 'Auftrag', line_no: 'Position', quantity: 'Menge', unit_price: 'Einzelpreis', line_total: 'Gesamtpreis' },
  },
  delivery: {
    title: 'Lieferung',
    fields: { id: 'Kennung', tenant_id: 'Mandant', fk_delivery_order: 'Auftrag', carrier: 'Versanddienst', shipped_at: 'Versandt am' },
  },
}

/** What the two firms' people say differently, each as its own list of what the firm holds says it (firm/words.ts, firm/words-de.ts). */
interface Trade {
  quotation: string
  quotationLine: string
  quotedOn: string
  workReport: string
  paymentDays: string
  nextService: string
  invoiced: string
  toInvoice: string
  invoicedOrders: string
}

const SWISS: Trade = {
  quotation: 'Offerte',
  quotationLine: 'Offertposition',
  quotedOn: 'Offertdatum',
  workReport: 'Arbeitsrapport',
  paymentDays: 'Zahlungsfrist (Tage)',
  nextService: 'Nächster Service',
  invoiced: 'verrechnet',
  toInvoice: 'Zu verrechnen',
  invoicedOrders: 'Verrechnet',
}

const GERMAN: Trade = {
  quotation: 'Angebot',
  quotationLine: 'Angebotsposition',
  quotedOn: 'Angebotsdatum',
  workReport: 'Arbeitsbericht',
  paymentDays: 'Zahlungsziel (Tage)',
  nextService: 'Nächste Wartung',
  invoiced: 'abgerechnet',
  toInvoice: 'Abzurechnen',
  invoicedOrders: 'Abgerechnet',
}

/** A building services firm's forms, in the words of its country. */
const firmWords = (trade: Trade): Readonly<Record<FirmFormName, GermanWords>> => ({
  customer: {
    title: 'Kunde',
    fields: {
      customer_no: 'Kunden-Nr.',
      name: 'Name',
      contact: 'Ansprechperson',
      street: 'Adresse',
      postcode: 'PLZ',
      city: 'Ort',
      email: 'E-Mail',
      payment_days: trade.paymentDays,
      business: 'Geschäftskunde',
      active: 'Aktiv',
      row_version: 'Version',
    },
  },
  installation: {
    title: 'Anlage',
    fields: {
      id: 'Nummer',
      fk_installation_customer: 'Kunde',
      kind: 'Art',
      model: 'Modell',
      installed_on: 'Eingebaut am',
      next_service_on: trade.nextService,
    },
    // German in the database already, since the firm is.
    options: { kind: { Heizung: 'Heizung', Kälte: 'Kälte', Lüftung: 'Lüftung', Sanitär: 'Sanitär' } },
  },
  article: {
    title: 'Artikel',
    fields: {
      article_no: 'Artikel-Nr.',
      fk_article_group: 'Artikelgruppe',
      fk_article_supplier: 'Lieferant',
      name: 'Bezeichnung',
      unit: 'Einheit',
      price: 'Preis',
      active: 'Aktiv',
    },
  },
  quotation: {
    title: trade.quotation,
    fields: {
      id: 'Nummer',
      fk_quotation_customer: 'Kunde',
      quoted_on: trade.quotedOn,
      valid_until: 'Gültig bis',
      status: 'Status',
      amount: 'Betrag',
    },
    options: { status: { open: 'offen', accepted: 'angenommen', declined: 'abgelehnt' } },
  },
  'quotation-line': {
    title: trade.quotationLine,
    fields: {
      fk_quotation_line_quotation: trade.quotation,
      line_no: 'Position',
      fk_quotation_line_article: 'Artikel',
      quantity: 'Menge',
      unit_price: 'Einzelpreis',
    },
  },
  order: {
    title: 'Auftrag',
    fields: {
      id: 'Nummer',
      fk_work_order_customer: 'Kunde',
      fk_work_order_installation: 'Anlage',
      fk_work_order_quotation: trade.quotation,
      ordered_on: 'Auftragsdatum',
      status: 'Status',
      remark: 'Bemerkung',
      billing_name: 'Rechnungsempfänger',
      billing_contact: 'Rechnungskontakt',
      billing_street: 'Rechnungsadresse',
      billing_postcode: 'Rechnungs-PLZ',
      billing_city: 'Rechnungsort',
      billing_business: 'Empfänger ist eine Firma',
      performed_on: 'Ausgeführt am',
      invoice_no: 'Rechnungs-Nr.',
      invoiced_on: 'Rechnungsdatum',
      due_on: 'Fällig am',
      reference: 'Referenz',
    },
    options: { status: { open: 'offen', done: 'erledigt', invoiced: trade.invoiced } },
    views: { 'To invoice': trade.toInvoice, Open: 'Offen', Invoiced: trade.invoicedOrders },
  },
  'order-line': {
    title: 'Auftragsposition',
    fields: {
      fk_work_order_line_order: 'Auftrag',
      line_no: 'Position',
      fk_work_order_line_article: 'Artikel',
      description: 'Bezeichnung',
      unit: 'Einheit',
      quantity: 'Menge',
      unit_price: 'Einzelpreis',
      amount: 'Betrag',
    },
  },
  'work-report': {
    title: trade.workReport,
    fields: {
      id: 'Nummer',
      fk_work_report_order: 'Auftrag',
      fk_work_report_employee: 'Ausgeführt von',
      worked_on: 'Ausgeführt am',
      hours: 'Stunden',
    },
  },
  invoice: {
    title: 'Rechnung',
    fields: {
      invoice_no: 'Rechnungs-Nr.',
      fk_invoice_order: 'Auftrag',
      fk_invoice_customer: 'Kunde',
      invoiced_on: 'Rechnungsdatum',
      due_on: 'Fällig am',
      amount: 'Betrag',
      open_amount: 'Offener Betrag',
    },
  },
  payment: { title: 'Zahlung', fields: { id: 'Nummer', fk_payment_invoice: 'Rechnung', paid_on: 'Bezahlt am', amount: 'Betrag' } },
  reminder: { title: 'Mahnung', fields: { id: 'Nummer', fk_reminder_invoice: 'Rechnung', sent_on: 'Versandt am', level: 'Mahnstufe', fee: 'Mahngebühr' } },
  'turnover-month': { title: 'Umsatz je Monat', fields: { month: 'Monat', amount: 'Betrag', label: 'Monat (kurz)', business_year: 'Geschäftsjahr' } },
  'turnover-customer': { title: 'Umsatz je Kunde', fields: { year: 'Jahr', fk_turnover_customer_customer: 'Kunde', name: 'Name', amount: 'Betrag' } },
  'turnover-group': {
    title: 'Umsatz je Artikelgruppe',
    fields: { month: 'Monat', fk_turnover_group_group: 'Artikelgruppe', name: 'Bezeichnung', amount: 'Betrag', label: 'Monat (kurz)' },
  },
  contents: { title: 'Datenbestand', fields: { place: 'Reihenfolge', name: 'Name', holds: 'Inhalt', row_count: 'Einträge' } },
})

const FIRMS: Readonly<Record<FirmForms['schema'], Readonly<Record<FirmFormName, GermanWords>>>> = { firm: firmWords(SWISS), firm_de: firmWords(GERMAN) }

/** A form's words in German. */
export function germanOf(id: DemoFormId): GermanWords {
  const firm = firmOf(id)
  return firm === undefined ? SALES[id as SalesFormId] : FIRMS[firm.schema][id.slice(firm.prefix.length) as FirmFormName]
}
