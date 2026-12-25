import { FIRST_NAMES, LAST_NAMES } from '../data/words.js'

/*
 * The words the building services firms' data is made of (0215, 0222), and
 * the Swiss firm's; the German one's are words-de.ts. The firms, their
 * customers, their people and their suppliers are invented; towns and their
 * postcodes are real ones, street names are common ones, and no
 * combination is meant to name anybody. Plain lists, so a reader can see
 * every value the generator can write.
 */

/** A kind of customer, by what its name begins with, and how often one is drawn. */
export interface CustomerKind {
  readonly name: string
  readonly weight: number
  /** Whose name follows: nobody's but the person's own, the town's, or an owner's. */
  readonly of: 'person' | 'town' | 'owner'
  /** What always follows an owner's; where nothing is said, some are a GmbH. */
  readonly always?: '' | ` ${string}`
}

/** Everything a firm's rows say in words, and what its country's custom decides. */
export interface FirmWords {
  readonly firstNames: readonly string[]
  readonly lastNames: readonly string[]
  /** Towns the firm works in, with a postcode each. */
  readonly towns: ReadonlyArray<readonly [postcode: string, town: string]>
  readonly streets: readonly string[]
  readonly customers: readonly CustomerKind[]
  /** What follows the @ of a customer's address. */
  readonly mail: string
  /** The days a customer has to pay in, and how many have them. */
  readonly paymentDays: ReadonlyArray<readonly [days: number, weight: number]>
  /** The fee of each reminder, in cents, the first to the third. */
  readonly fees: readonly [number, number, number]
  readonly groups: readonly GroupWords[]
  readonly suppliers: ReadonlyArray<readonly [name: string, city: string]>
  readonly installations: ReadonlyArray<readonly [kind: string, models: readonly string[]]>
  readonly remarks: readonly string[]
  readonly trades: ReadonlyArray<readonly [trade: string, weight: number]>
  /** The one of its trades that goes to no customer. */
  readonly office: string
  /** What there is to look around in, as its people call it, what it holds, and the tables counted for it. */
  readonly contents: ReadonlyArray<readonly [name: string, holds: string, ...tables: string[]]>
}

/** Near Zollikofen, where the starters of Formancy Report put the firm. */
const TOWNS: FirmWords['towns'] = [
  ['3000', 'Bern'],
  ['3007', 'Bern'],
  ['3012', 'Bern'],
  ['3018', 'Bern'],
  ['3027', 'Bern'],
  ['3052', 'Zollikofen'],
  ['3053', 'Münchenbuchsee'],
  ['3063', 'Ittigen'],
  ['3072', 'Ostermundigen'],
  ['3073', 'Gümligen'],
  ['3074', 'Muri bei Bern'],
  ['3084', 'Wabern'],
  ['3098', 'Köniz'],
  ['3110', 'Münsingen'],
  ['3123', 'Belp'],
  ['3172', 'Niederwangen'],
  ['3250', 'Lyss'],
  ['3302', 'Moosseedorf'],
  ['3303', 'Jegenstorf'],
  ['3322', 'Urtenen-Schönbühl'],
  ['3400', 'Burgdorf'],
  ['3414', 'Oberburg'],
  ['3422', 'Kirchberg'],
  ['3429', 'Hindelbank'],
  ['3506', 'Grosshöchstetten'],
  ['3510', 'Konolfingen'],
  ['3600', 'Thun'],
  ['3612', 'Steffisburg'],
  ['3629', 'Kiesen'],
  ['3270', 'Aarberg'],
]

const STREETS: readonly string[] = [
  'Hauptstrasse',
  'Bahnhofstrasse',
  'Dorfstrasse',
  'Industriestrasse',
  'Schulstrasse',
  'Kirchgasse',
  'Bernstrasse',
  'Thunstrasse',
  'Gartenstrasse',
  'Lindenweg',
  'Birkenweg',
  'Rosenweg',
  'Mühleweg',
  'Feldstrasse',
  'Sonnenrain',
  'Oberdorfstrasse',
  'Brunnenweg',
  'Wiesenstrasse',
  'Marktgasse',
  'Sägeweg',
]

const CUSTOMERS: readonly CustomerKind[] = [
  { name: 'Privat', weight: 9, of: 'person' },
  { name: 'Bäckerei', weight: 2, of: 'owner' },
  { name: 'Restaurant', weight: 2, of: 'owner' },
  { name: 'Hotel', weight: 1, of: 'owner' },
  { name: 'Garage', weight: 2, of: 'owner' },
  { name: 'Metzgerei', weight: 1, of: 'owner' },
  { name: 'Schreinerei', weight: 1, of: 'owner' },
  { name: 'Zahnarztpraxis', weight: 1, of: 'owner' },
  { name: 'Coiffeur', weight: 1, of: 'owner' },
  { name: 'Liegenschaften', weight: 3, of: 'owner', always: ' AG' },
  { name: 'Gemeinde', weight: 1, of: 'town' },
  { name: 'Schule', weight: 1, of: 'town' },
]

/** Every group of articles: its name, the unit its goods are sold in, how often a line is of it, and what it sells with a price in cents. */
export interface GroupWords {
  readonly name: string
  readonly unit: string
  readonly weight: number
  readonly goods: ReadonlyArray<readonly [string, number]>
  /** The sizes each comes in, and what each does to the price, in per cent. */
  readonly sizes: ReadonlyArray<readonly [string, number]>
}

const GROUPS: readonly GroupWords[] = [
  {
    name: 'Arbeit',
    unit: 'h',
    weight: 9,
    goods: [
      ['Arbeitszeit Servicetechniker', 128_00],
      ['Arbeitszeit Monteur', 115_00],
      ['Arbeitszeit Lernende', 62_00],
      ['Planung und Beratung', 145_00],
    ],
    sizes: [['', 100]],
  },
  {
    name: 'Fahrt und Pauschalen',
    unit: 'Pausch.',
    weight: 5,
    goods: [
      ['Fahrzeugpauschale Region Bern', 65_00],
      ['Wartung Heizung, Grundpauschale', 280_00],
      ['Wartung Lüftung, Grundpauschale', 480_00],
      ['Pikett-Einsatz', 190_00],
      ['Entsorgung', 45_00],
      ['Kleinmaterial', 23_45],
    ],
    sizes: [['', 100]],
  },
  {
    name: 'Heizung',
    unit: 'Stk',
    weight: 4,
    goods: [
      ['Umwälzpumpe', 389_00],
      ['Expansionsgefäss', 148_00],
      ['Heizkörperventil', 42_50],
      ['Thermostatkopf', 29_80],
      ['Sicherheitsventil', 54_00],
      ['Brennerdüse', 18_60],
    ],
    sizes: [
      ['DN 15', 90],
      ['DN 20', 100],
      ['DN 25', 118],
      ['DN 32', 145],
    ],
  },
  {
    name: 'Lüftung',
    unit: 'Stk',
    weight: 4,
    goods: [
      ['Ersatzfilter F7', 38_50],
      ['Vorfilter G4', 21_00],
      ['Keilriemen SPA', 27_80],
      ['Ventilatorlager', 96_00],
      ['Druckdifferenzschalter', 112_40],
      ['Brandschutzklappe', 318_00],
    ],
    sizes: [
      ['klein', 88],
      ['mittel', 100],
      ['gross', 136],
    ],
  },
  {
    name: 'Sanitär',
    unit: 'Stk',
    weight: 4,
    goods: [
      ['Waschtischmischer', 214_00],
      ['Spülkasten', 176_00],
      ['Eckventil', 24_90],
      ['Duschbrause', 68_00],
      ['Siphon', 32_00],
      ['Boiler-Heizeinsatz', 265_00],
    ],
    sizes: [
      ['Standard', 100],
      ['Komfort', 142],
    ],
  },
  {
    name: 'Rohre und Formstücke',
    unit: 'm',
    weight: 3,
    goods: [
      ['Kupferrohr', 16_80],
      ['Verbundrohr', 9_40],
      ['Edelstahlrohr', 24_60],
      ['Rohrisolation', 7_20],
      ['Dichtungsband EPDM', 4_35],
    ],
    sizes: [
      ['15 mm', 80],
      ['18 mm', 90],
      ['22 mm', 100],
      ['28 mm', 128],
      ['35 mm', 165],
    ],
  },
  {
    name: 'Kälte und Klima',
    unit: 'Stk',
    weight: 2,
    goods: [
      ['Kondensatpumpe', 189_00],
      ['Wandkonsole für Aussengerät', 74_00],
      ['Innengerät', 940_00],
      ['Fernbedienung', 88_00],
    ],
    sizes: [
      ['2.5 kW', 92],
      ['3.5 kW', 100],
      ['5.0 kW', 134],
    ],
  },
  {
    name: 'Steuerung',
    unit: 'Stk',
    weight: 2,
    goods: [
      ['Raumthermostat', 119_00],
      ['Aussenfühler', 46_00],
      ['Heizungsregler', 498_00],
      ['Funkmodul', 134_00],
    ],
    sizes: [
      ['', 100],
      ['Smart', 148],
    ],
  },
]

const SUPPLIERS: FirmWords['suppliers'] = [
  ['Haustechnik Grosshandel Aare', 'Bern'],
  ['Rohrwerk Emmental', 'Burgdorf'],
  ['Lufttechnik Seeland', 'Lyss'],
  ['Kältebedarf Thunersee', 'Thun'],
  ['Armaturen Oberland', 'Steffisburg'],
  ['Pumpenhandel Mittelland', 'Olten'],
  ['Regeltechnik Jura', 'Solothurn'],
  ['Dichtungen und Filter Bern-Ost', 'Ostermundigen'],
]

const INSTALLATIONS: FirmWords['installations'] = [
  ['Heizung', ['Wärmepumpe Luft/Wasser 8 kW', 'Wärmepumpe Sole/Wasser 12 kW', 'Gasheizung 24 kW', 'Pelletheizung 15 kW', 'Ölheizung 28 kW']],
  ['Lüftung', ['Komfortlüftung 250 m³/h', 'Lüftungsanlage 1200 m³/h', 'Küchenabluft 2400 m³/h', 'Monoblock 5000 m³/h']],
  ['Sanitär', ['Boiler 300 l', 'Enthärtungsanlage', 'Hebeanlage']],
  ['Kälte', ['Klimagerät Split 3.5 kW', 'Kühlraum 8 m³', 'Kaltwassersatz 20 kW']],
]

const REMARKS: readonly string[] = [
  'Zutritt über den Hauswart, vorher anrufen.',
  'Bitte vor 9 Uhr, danach ist Betrieb.',
  'Schlüssel liegt beim Empfang.',
  'Anlage ist im Untergeschoss, Lift vorhanden.',
  'Kundin wünscht Rechnung an die Verwaltung.',
  'Folgetermin für den Filterwechsel vereinbaren.',
]

const TRADES: FirmWords['trades'] = [
  ['Servicetechnik', 7],
  ['Montage', 9],
  ['Planung', 2],
  ['Lernende', 4],
  ['Büro', 2],
]

export const SWISS_WORDS: FirmWords = {
  firstNames: FIRST_NAMES,
  lastNames: LAST_NAMES,
  towns: TOWNS,
  streets: STREETS,
  customers: CUSTOMERS,
  mail: 'example.ch',
  paymentDays: [
    [30, 8],
    [10, 1],
    [60, 1],
  ],
  fees: [0, 20_00, 40_00],
  groups: GROUPS,
  suppliers: SUPPLIERS,
  installations: INSTALLATIONS,
  remarks: REMARKS,
  trades: TRADES,
  office: 'Büro',
  contents: [
    ['Kundschaft', 'Name, Adresse und Zahlungsfrist', 'customer'],
    ['Anlagen', 'Was bei wem steht, und wann der nächste Service fällig ist', 'installation'],
    ['Artikel', 'Preis, Einheit, Artikelgruppe und Lieferant', 'article'],
    ['Artikelgruppen', 'Wonach der Umsatz geordnet ist', 'article_group'],
    ['Lieferanten', 'Woher die Artikel kommen', 'supplier'],
    ['Mitarbeitende', 'Wer auf den Rapporten steht', 'employee'],
    ['Offerten', 'Offen, angenommen oder abgelehnt', 'quotation'],
    ['Offertpositionen', 'Artikel, Menge und Preis', 'quotation_line'],
    ['Aufträge', 'Offen, erledigt oder verrechnet', 'work_order'],
    ['Auftragspositionen', 'Artikel, Menge und Preis', 'work_order_line'],
    ['Arbeitsrapporte', 'Wer an welchem Tag wie lange gearbeitet hat', 'work_report'],
    ['Rechnungen', 'Betrag, Frist und was noch offen ist', 'invoice'],
    ['Zahlungen', 'Tag und Betrag', 'payment'],
    ['Mahnungen', 'Stufe, Tag und Gebühr', 'reminder'],
    ['Umsatz', 'Je Monat, je Artikelgruppe und je Kundin oder Kunde', 'turnover_month', 'turnover_customer', 'turnover_group'],
  ],
}
