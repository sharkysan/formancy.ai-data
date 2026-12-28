/** Creating records from a CSV file. */
export const LINES = {
  // lines-said.ts
  'Import CSV': 'CSV importieren',
  'Do not import': 'Nicht importieren',
  'CSV file': 'CSV-Datei',
  'A file this form’s Download CSV made, or any other CSV file, whose columns you then give their fields: UTF-8, a comma or a semicolon between cells, at most 16 MB.':
    'Eine Datei, die „CSV exportieren“ in diesem Formular erstellt hat, oder eine andere CSV-Datei, deren Spalten Sie danach den Feldern zuordnen: als UTF-8 gespeichert, die Zellen durch Komma oder Semikolon getrennt, höchstens 16 MB groß.',
  'Check the lines': 'Zeilen prüfen',
  'Change the columns': 'Spaltenzuordnung ändern',
  'Choose another file': 'Andere Datei wählen',
  Stop: 'Anhalten',
  Continue: 'Fortsetzen',
  'Create them': 'Anlegen',
  'Download the refused lines': 'Abgelehnte Zeilen herunterladen',
  'Download the lines not created': 'Nicht angelegte Zeilen herunterladen',
  'All lines': 'Alle Zeilen',
  'Refused lines': 'Abgelehnte Zeilen',
  Line: 'Zeile',
  'Will be': 'Ergebnis',
  'Checking the lines': 'Zeilen werden geprüft',
  'Creating records': 'Datensätze werden angelegt',
  'Give each column the field it fills, or Not written. A lookup’s column holds its key, as Download CSV heads it “(key)”, or the label its options show, which fills it where exactly one option bears that label.':
    'Ordnen Sie jeder Spalte das Feld zu, das sie füllt, oder wählen Sie „Nicht übernehmen“. Die Spalte eines Auswahlfelds enthält entweder seinen Schlüssel – „CSV exportieren“ setzt dann „(key)“ in die Kopfzeile – oder die Bezeichnung, die seine Optionen zeigen. Eine Bezeichnung füllt das Feld nur, wenn genau eine Option sie trägt.',
  'Read as separated by semicolons.': 'Mit Semikolon als Trennzeichen gelesen.',
  'Nothing has been written.': 'Es wurde nichts gespeichert.',
  'Nothing has been written yet.': 'Es wurde noch nichts gespeichert.',
  'Nothing is written while the lines are checked.': 'Während der Prüfung wird nichts gespeichert.',
  'Each line is created on its own: one the database refuses then is named, and the others are created. Nothing is undone.':
    'Jede Zeile wird für sich angelegt: Lehnt die Datenbank dabei eine ab, wird sie genannt, und die übrigen werden angelegt. Bereits angelegte Datensätze bleiben bestehen.',
  '{first} to {last}': '{first} bis {last}',
  'line {lines}': 'Zeile {lines}',
  'lines {lines}': 'Zeilen {lines}',
  '{field}: {reason}': '{field}: {reason}',
  'Create {title} records from a CSV file': 'Datensätze in „{title}“ aus einer CSV-Datei anlegen',
  'Give each column of {file} its field': 'Jeder Spalte von {file} ihr Feld zuordnen',
  'Check the lines of {file}': 'Zeilen aus {file} prüfen',
  'No line of {file} can be created': 'Keine Zeile aus {file} kann angelegt werden',
  'Create {count} {title} record?': '{count} Datensatz in „{title}“ anlegen?',
  'Create {count} {title} records?': '{count} Datensätze in „{title}“ anlegen?',
  'Create {count} {title} record': '{count} Datensatz in „{title}“ anlegen',
  'Create {count} {title} records': '{count} Datensätze in „{title}“ anlegen',
  '{lines}: {creatable}, {refused}.': '{lines}: {creatable}, {refused}.',
  '{count} line read from {file}': '{count} Zeile aus {file} gelesen',
  '{count} lines read from {file}': '{count} Zeilen aus {file} gelesen',
  'Checked {count} line': '{count} Zeile geprüft',
  'Checked {count} lines': '{count} Zeilen geprüft',
  '{count} can be created|one': '{count} kann angelegt werden',
  '{count} can be created': '{count} können angelegt werden',
  '{count} is refused': '{count} wurde abgelehnt',
  '{count} are refused': '{count} wurden abgelehnt',
  'The columns of {file} were matched to this form’s fields by their headers.':
    'Die Spalten von {file} wurden anhand der Kopfzeile den Feldern dieses Formulars zugeordnet.',
  '{column}: not written. {reason}': '{column}: wird nicht übernommen. {reason}',
  '{column}: written to {field}.': '{column}: wird ins Feld {field} übernommen.',
  '{column}: written to {field}, by its key.': '{column}: wird ins Feld {field} übernommen, anhand des Schlüssels.',
  '{column}: written to {field}, as the one option bearing its label.':
    '{column}: wird ins Feld {field} übernommen, als die eine Option mit dieser Bezeichnung.',
  'Line {line} — {reason}': 'Zeile {line} – {reason}',
  'Lines {lines} — {reason}': 'Zeilen {lines} – {reason}',
  'created|of a line': 'wird angelegt',
  'refused: {reason}': 'abgelehnt: {reason}',
  'A record with its key is there: this line created it, or it was stored before.':
    'Ein Datensatz mit diesem Schlüssel ist vorhanden: Er wurde aus dieser Zeile angelegt oder war schon vorher gespeichert.',
  'Created {done} of {count} line.': '{done} von {count} Zeile angelegt.',
  'Created {done} of {count} lines.': '{done} von {count} Zeilen angelegt.',
  'Line {lines} may have been created: only a search of yours can tell. Search for it before choosing this line again.':
    'Zeile {lines} wurde möglicherweise angelegt. Das lässt sich nur mit einer Suche feststellen: Suchen Sie nach dem Datensatz, bevor Sie diese Zeile erneut wählen.',
  'Lines {lines} may have been created: only a search of yours can tell. Search for them before choosing these lines again.':
    'Die Zeilen {lines} wurden möglicherweise angelegt. Das lässt sich nur mit einer Suche feststellen: Suchen Sie nach den Datensätzen, bevor Sie diese Zeilen erneut wählen.',
  'Not sent, so not created: {lines}.': 'Nicht gesendet, also nicht angelegt: {lines}.',
  'Reading {file}…': '{file} wird gelesen…',
  'Checked {done} of {count} line.': '{done} von {count} Zeile geprüft.',
  'Checked {done} of {count} lines.': '{done} von {count} Zeilen geprüft.',
  'Answered {done} of {count} line.': '{done} von {count} Zeile verarbeitet.',
  'Answered {done} of {count} lines.': '{done} von {count} Zeilen verarbeitet.',
  'Checking {count} line of {file}.': '{count} Zeile aus {file} wird geprüft.',
  'Checking {count} lines of {file}.': '{count} Zeilen aus {file} werden geprüft.',
  'Stopped checking after {done} of {count} line.': 'Prüfung nach {done} von {count} Zeile angehalten.',
  'Stopped checking after {done} of {count} lines.': 'Prüfung nach {done} von {count} Zeilen angehalten.',
  'Creating {count} {title} record.': '{count} Datensatz in „{title}“ wird angelegt.',
  'Creating {count} {title} records.': '{count} Datensätze in „{title}“ werden angelegt.',
  'Stopped.': 'Angehalten.',
  'Stopped: what became of line {lines} is not known.': 'Angehalten: Was aus Zeile {lines} geworden ist, ist nicht bekannt.',
  'Stopped: what became of lines {lines} is not known.': 'Angehalten: Was aus den Zeilen {lines} geworden ist, ist nicht bekannt.',
  'Line {lines} could not be read, so the file leaves it out: mend it in {file}.':
    'Zeile {lines} konnte nicht gelesen werden und fehlt deshalb in der Datei. Korrigieren Sie sie in {file}.',
  'Lines {lines} could not be read, so the file leaves them out: mend them in {file}.':
    'Die Zeilen {lines} konnten nicht gelesen werden und fehlen deshalb in der Datei. Korrigieren Sie sie in {file}.',

  // lines-choose.tsx
  'Why the file is refused': 'Warum die Datei abgelehnt wird',

  // lines-file.ts
  'Not sent, so not created.': 'Nicht gesendet, also nicht angelegt.',
  'Not created: no record has its key.': 'Nicht angelegt: Kein Datensatz hat diesen Schlüssel.',
  'It may have been created: only a search of yours can tell. Search for it before choosing it again.':
    'Die Zeile wurde möglicherweise angelegt. Das lässt sich nur mit einer Suche feststellen: Suchen Sie nach dem Datensatz, bevor Sie die Zeile erneut wählen.',

  // lines-flow.ts
  'No line of this file can be sent: each is said below. Mend them and choose the file again.':
    'Keine Zeile dieser Datei kann gesendet werden. Die Gründe stehen unten. Korrigieren Sie die Zeilen und wählen Sie die Datei erneut.',
  'The data server stopped before the first line of this page: its time for one request ran out. Continue sends the lines not sent.':
    'Der Server hat vor der ersten der gesendeten Zeilen aufgehört, weil seine Zeit für eine Anfrage abgelaufen war. „Fortsetzen“ sendet die Zeilen, die noch fehlen.',
  'The check could not read it: {reason}': 'Die Prüfung war nicht möglich: {reason}',

  // lines-grid.tsx
  'Lines of {file}': 'Zeilen aus {file}',
  Show: 'Anzeigen',
  'Lines shown': 'Angezeigte Zeilen',
  'Showing {first}–{last} of {count} lines.': 'Zeilen {first}–{last} von {count}.',
  'Previous lines': 'Vorherige Zeilen',
  'Next lines': 'Nächste Zeilen',

  // lines-mapping.ts
  'Not written': 'Nicht übernehmen',
  '{field} (label)': '{field} (Bezeichnung)',
  '{field} (key)': '{field} (Schlüssel)',
  'Column {place}': 'Spalte {place}',
  '{header} (column {place})': '{header} (Spalte {place})',
  '“{column}”': '„{column}“',
  '{field} is chosen for {columns} too: choose it for one column.': 'Das Feld {field} ist auch für {columns} gewählt. Wählen Sie es nur für eine Spalte.',

  // lines-preview.tsx
  'What each column does': 'Was mit jeder Spalte geschieht',
  'The refused lines': 'Abgelehnte Zeilen',

  // lines-progress.tsx
  'Stops once the page out is answered.': 'Hält an, sobald die gesendeten Zeilen verarbeitet sind.',
} as const
