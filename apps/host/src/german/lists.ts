/** The records' list: its search, filters, columns, pages and views. */
export const LISTS = {
  // records.tsx, records-search.tsx
  'Show the records as': 'Datensätze anzeigen als',
  Grid: 'Tabelle',
  Tree: 'Baum',
  'Filter as text': 'Filter als Text',
  Off: 'Aus',
  On: 'Ein',
  'Search records': 'Datensätze durchsuchen',
  Search: 'Suche',
  'Looks in {fields}.': 'Sucht in {fields}.',

  // record-tree.tsx, tree-lines.ts
  'Loading the records with no parent.': 'Die Datensätze der obersten Ebene werden geladen.',
  'More records': 'Weitere Datensätze',
  'No records have no {field}.': 'Es gibt keine Datensätze, bei denen „{field}“ leer ist.',
  'No records name {record} as their {field}.': 'Kein Datensatz nennt {record} unter „{field}“.',

  // pager.tsx, pages.tsx
  'Clear search': 'Suche leeren',
  'Ask again': 'Erneut versuchen',
  'How many pages there are is not known.': 'Wie viele Seiten es gibt, ist nicht bekannt.',
  'This list is longer than {rows} rows: a number goes as far as page {page}, and Next page on from there.':
    'Diese Liste hat mehr als {rows} Zeilen: Mit einer Zahl kommen Sie bis Seite {page}, von dort geht es mit „Nächste Seite“ weiter.',
  Pages: 'Seiten',
  Page: 'Seite',
  'First page': 'Erste Seite',
  'Previous page': 'Vorherige Seite',
  'Next page': 'Nächste Seite',
  'Last page': 'Letzte Seite',
  'of {pages}': 'von {pages}',
  'of {pages}+': 'von {pages}+',

  // view-picker.tsx
  Views: 'Ansichten',
  'All records': 'Alle Datensätze',
  'Your own filter and sort': 'Eigene Filterung und Sortierung',
  'Your view': 'Ihre Ansicht',
  'Your views': 'Ihre Ansichten',
  'Name of your view': 'Name Ihrer Ansicht',
  'Save as view': 'Als Ansicht speichern',
  'Saved your view “{name}”.': 'Ihre Ansicht „{name}“ wurde gespeichert.',
  'Remove your view': 'Ihre Ansicht löschen',
  'Removed your view “{name}”.': 'Ihre Ansicht „{name}“ wurde gelöscht.',

  // columns-panel.tsx, widths.ts
  Columns: 'Spalten',
  'Show {column}': '{column} anzeigen',
  'Move {column} up': '{column} nach oben verschieben',
  Up: 'Nach oben',
  'Move {column} down': '{column} nach unten verschieben',
  Down: 'Nach unten',
  'Make {column} narrower': '{column} schmaler machen',
  'Make {column} wider': '{column} breiter machen',
  'Fit {column} to its content': '{column} an den Inhalt anpassen',
  Fit: 'Anpassen',
  'One column stays shown: a row is opened through its cells.': 'Eine Spalte bleibt immer sichtbar: Über ihre Zellen wird eine Zeile geöffnet.',
  'Reset columns': 'Spalten zurücksetzen',
  '{column} is sized to its content.': '{column} ist an den Inhalt angepasst.',
  '{column} is as wide as a column goes: {width} pixels.': '{column} ist so breit, wie eine Spalte sein kann: {width} Pixel.',
  '{column} is as narrow as its header lets it be: {width} pixels.': '{column} ist so schmal, wie es die Überschrift zulässt: {width} Pixel.',
  '{column} is {width} pixels wide.': '{column} ist {width} Pixel breit.',

  // header-cell.tsx, filter-panel.tsx
  'Filter {column}': '{column} filtern',
  'Filter {column}, filtered': '{column} filtern, Filter aktiv',
  '{condition}. Done keeps it; what you set here takes its place.':
    '{condition}. „Fertig“ behält diese Bedingung; was Sie hier einstellen, tritt an ihre Stelle.',
  'Clear|a filter': 'Aufheben',

  // filter-values.tsx, filter-draft.ts
  'Whole days in UTC.': 'Ganze Tage in UTC.',
  'Whole days as stored.': 'Ganze Tage, wie gespeichert.',
  'Or only whether it has a value': 'Oder nur danach, ob ein Wert vorhanden ist',
  'Has a value': 'Wert vorhanden',
  Contains: 'Enthält',
  Is: 'Ist',
  'Is any of': 'Ist einer dieser Werte',
  'Is any of|records': 'Ist einer dieser Datensätze',
  From: 'Von',
  To: 'Bis',
  Any: 'Beliebig',
  Empty: 'Leer',
  'Not empty': 'Nicht leer',
  'Select all': 'Alle ankreuzen',
  'Select none': 'Alle abwählen',
  'Find a record': 'Datensatz suchen',
  'Records of {field}': 'Datensätze zu {field}',

  // filter-terms.ts
  '“{value}”': '„{value}“',
  '{label} is {value}': '{label} ist {value}',
  '{label} contains “{text}”': '{label} enthält „{text}“',
  '{label} has no value': '{label} hat keinen Wert',
  '{label} has a value': '{label} hat einen Wert',
  '{label} is between {from} and {to}': '{label} ist zwischen {from} und {to}',
  '{label} is over {from}': '{label} ist größer als {from}',
  '{label} is at least {from}': '{label} ist mindestens {from}',
  '{label} is under {to}': '{label} ist kleiner als {to}',
  '{label} is at most {to}': '{label} ist höchstens {to}',
  '{label} is over {from} and under {to}': '{label} ist größer als {from} und kleiner als {to}',
  '{label} is over {from} and at most {to}': '{label} ist größer als {from} und höchstens {to}',
  '{label} is at least {from} and under {to}': '{label} ist mindestens {from} und kleiner als {to}',
  '{label} is after {from}': '{label} ist nach dem {from}',
  '{label} is on or after {from}': '{label} ist frühestens am {from}',
  '{label} is before {to}': '{label} ist vor dem {to}',
  '{label} is on or before {to}': '{label} ist spätestens am {to}',
  '{label} is after {from} and before {to}': '{label} ist nach dem {from} und vor dem {to}',
  '{label} is after {from} and on or before {to}': '{label} ist nach dem {from} und spätestens am {to}',
  '{label} is on or after {from} and before {to}': '{label} ist frühestens am {from} und vor dem {to}',
  '{condition}, whole days in UTC': '{condition}, ganze Tage in UTC',
  '{condition}, whole days as stored': '{condition}, ganze Tage wie gespeichert',

  // filter-chips.tsx, grid-filter.tsx
  'Filtered by': 'Filter:',
  'Remove {condition}': 'Bedingung entfernen: {condition}',
  'Undo removing {condition}': 'Entfernen rückgängig machen: {condition}',
  'Clear filter': 'Filter aufheben',
  'Undo clearing the filter': 'Aufheben des Filters rückgängig machen',
  'No rows match all of these.': 'Keine Zeile erfüllt alle diese Bedingungen.',
  'Try without {condition}': 'Ohne diese Bedingung versuchen: {condition}',
  'As text': 'Als Text',
  'Filter a column by its funnel, or by Alt+Down on its header. On a cell, = keeps the rows with its value.':
    'Eine Spalte filtern Sie über den Trichter in ihrer Überschrift oder dort mit Alt+Pfeil nach unten. In einer Zelle lässt die Taste = nur die Zeilen mit demselben Wert stehen.',

  // filter-line.tsx
  Filter: 'Filter',
  'What may come next': 'Mögliche Fortsetzungen',
  'Not applied yet: Enter applies it, Esc puts back the filter.':
    'Noch nicht angewendet: Mit der Eingabetaste wenden Sie die Änderung an, mit Esc holen Sie den bisherigen Filter zurück.',
  'Conditions joined by and, applied with Enter.': 'Bedingungen werden mit „and“ verbunden und mit der Eingabetaste angewendet.',

  // download.tsx
  'Download CSV': 'CSV herunterladen',
  'Making {name}.': '{name} wird erstellt.',

  // grid-datasource.ts
  'This row cannot be opened: its key does not fit in a record token.': 'Diese Zeile lässt sich nicht öffnen, weil ihr Schlüssel dafür zu lang ist.',
  'Change the condition in Filter and press Enter, or remove it.':
    'Ändern Sie die Bedingung im Feld „Filter“ und drücken Sie die Eingabetaste, oder entfernen Sie die Bedingung.',
  'The rows shown are the list before this one, and stay until Ask again lists the new one.':
    'Die Zeilen gehören noch zur vorherigen Liste und bleiben stehen, bis „Erneut versuchen“ die neue Liste lädt.',
  'Loading rows {from}–{to}.': 'Zeilen {from}–{to} werden geladen.',
  'Loading {title} rows {from}–{to}.': '{title}: Zeilen {from}–{to} werden geladen.',
  'No records match “{search}”.': 'Zu „{search}“ wurden keine Datensätze gefunden.',
  'No records match “{search}” and the filter on {fields}.': 'Zu „{search}“ und dem Filter auf {fields} wurden keine Datensätze gefunden.',
  'No records match the filter on {fields}.': 'Zum Filter auf {fields} wurden keine Datensätze gefunden.',
  'No records.': 'Keine Datensätze.',
  'New record starts the first one.': 'Mit „Neuer Datensatz“ legen Sie den ersten an.',
  'No {title} rows match “{search}”.': '{title}: Zu „{search}“ wurden keine Zeilen gefunden.',
  'No {title} rows match “{search}” and the filter on {fields}.': '{title}: Zu „{search}“ und dem Filter auf {fields} wurden keine Zeilen gefunden.',
  'No {title} rows match the filter on {fields}.': '{title}: Zum Filter auf {fields} wurden keine Zeilen gefunden.',
  'No {title} rows.': '{title}: keine Zeilen.',
  'New {title} starts the first one.': 'Mit „{title} (neu)“ legen Sie die erste an.',
  'Rows {from}–{to}.': 'Zeilen {from}–{to}.',
  'Rows {from}–{to}; more follow.': 'Zeilen {from}–{to}; weitere folgen.',
  'Rows {from}–{to} of {total}.': 'Zeilen {from}–{to} von {total}.',
  'Rows {from}–{to} of more than {total}.': 'Zeilen {from}–{to} von mehr als {total}.',
  '{title} rows {from}–{to}.': '{title}: Zeilen {from}–{to}.',
  '{title} rows {from}–{to}; more follow.': '{title}: Zeilen {from}–{to}; weitere folgen.',
  '{title} rows {from}–{to} of {total}.': '{title}: Zeilen {from}–{to} von {total}.',
  '{title} rows {from}–{to} of more than {total}.': '{title}: Zeilen {from}–{to} von mehr als {total}.',
  'Filtered by {fields}.': 'Gefiltert nach {fields}.',
  '{n} of these rows cannot be opened.|one': '{n} dieser Zeilen lässt sich nicht öffnen.',
  '{n} of these rows cannot be opened.': '{n} dieser Zeilen lassen sich nicht öffnen.',
  'The record before these rows is gone, so the rows after it have moved up.':
    'Der Datensatz vor diesen Zeilen ist nicht mehr vorhanden, deshalb sind die Zeilen danach aufgerückt.',
  'The record those rows came after is gone, so the list starts again at its first page.':
    'Der Datensatz vor den gewünschten Zeilen ist nicht mehr vorhanden, deshalb beginnt die Liste wieder auf der ersten Seite.',

  // record-grid.tsx
  "= keeps a value of the page's rows; this row is under the page.":
    'Die Taste = filtert nach einem Wert aus den Zeilen der Seite; diese Zeile steht unter der Seite.',
  '= keeps no value of {column}: the filter cannot say one.': 'Die Taste = filtert nicht nach {column}: Dafür gibt es keine Bedingung.',

  // grid-options.tsx
  'Press ENTER to sort': 'Eingabetaste sortiert',
  'Sort priority {priority} of {count}': 'Sortierung {priority} von {count}',
} as const
