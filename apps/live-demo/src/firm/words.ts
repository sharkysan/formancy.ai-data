/*
 * The words the building services firm's data is made of (0215). The firm,
 * its customers, its people and its suppliers are invented; towns and their
 * postcodes are Swiss ones, street names are common ones, and no
 * combination is meant to name anybody. Plain lists, so a reader can see
 * every value the generator can write.
 */

/** Towns the firm works in, near Zollikofen where the starters of Formancy Report put it, with a postcode each. */
export const TOWNS: ReadonlyArray<readonly [string, string]> = [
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

export const STREETS: readonly string[] = [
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

/** What a customer's name begins with, and how often such a customer is drawn. */
export const CUSTOMER_KINDS: ReadonlyArray<readonly [string, number]> = [
  ['person', 9],
  ['Bäckerei', 2],
  ['Restaurant', 2],
  ['Hotel', 1],
  ['Garage', 2],
  ['Metzgerei', 1],
  ['Schreinerei', 1],
  ['Zahnarztpraxis', 1],
  ['Coiffeur', 1],
  ['Liegenschaften', 3],
  ['Gemeinde', 1],
  ['Schule', 1],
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

export const GROUPS: readonly GroupWords[] = [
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

export const SUPPLIERS: ReadonlyArray<readonly [string, string]> = [
  ['Haustechnik Grosshandel Aare', 'Bern'],
  ['Rohrwerk Emmental', 'Burgdorf'],
  ['Lufttechnik Seeland', 'Lyss'],
  ['Kältebedarf Thunersee', 'Thun'],
  ['Armaturen Oberland', 'Steffisburg'],
  ['Pumpenhandel Mittelland', 'Olten'],
  ['Regeltechnik Jura', 'Solothurn'],
  ['Dichtungen und Filter Bern-Ost', 'Ostermundigen'],
]

export const INSTALLATIONS: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['Heizung', ['Wärmepumpe Luft/Wasser 8 kW', 'Wärmepumpe Sole/Wasser 12 kW', 'Gasheizung 24 kW', 'Pelletheizung 15 kW', 'Ölheizung 28 kW']],
  ['Lüftung', ['Komfortlüftung 250 m³/h', 'Lüftungsanlage 1200 m³/h', 'Küchenabluft 2400 m³/h', 'Monoblock 5000 m³/h']],
  ['Sanitär', ['Boiler 300 l', 'Enthärtungsanlage', 'Hebeanlage']],
  ['Kälte', ['Klimagerät Split 3.5 kW', 'Kühlraum 8 m³', 'Kaltwassersatz 20 kW']],
]

export const REMARKS: readonly string[] = [
  'Zutritt über den Hauswart, vorher anrufen.',
  'Bitte vor 9 Uhr, danach ist Betrieb.',
  'Schlüssel liegt beim Empfang.',
  'Anlage ist im Untergeschoss, Lift vorhanden.',
  'Kundin wünscht Rechnung an die Verwaltung.',
  'Folgetermin für den Filterwechsel vereinbaren.',
]

export const TRADES_OF_STAFF: ReadonlyArray<readonly [string, number]> = [
  ['Servicetechnik', 7],
  ['Montage', 9],
  ['Planung', 2],
  ['Lernende', 4],
  ['Büro', 2],
]
