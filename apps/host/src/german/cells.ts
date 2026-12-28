/** Editing in the grid's cells. */
export const CELLS = {
  // grid-edit.ts
  'This row cannot be edited: it holds no version a save is checked against.':
    'Diese Zeile lässt sich nicht bearbeiten: Beim Speichern wäre nicht zu erkennen, ob sie inzwischen jemand geändert hat.',
  'You may read these records, not change them.': 'Sie dürfen diese Datensätze lesen, aber nicht ändern.',
  'This version has ended: it is history, and nothing in it changes.': 'Diese Version ist beendet: Sie gehört zum Verlauf und lässt sich nicht mehr ändern.',
  'The row is being saved: F2 waits for its answer.': 'Die Zeile wird gerade gespeichert: Mit F2 bearbeiten Sie sie, sobald die Antwort da ist.',
  'Its changes are kept in the row and its form; Load the saved record in its notice discards them.':
    'Die Änderungen bleiben in der Zeile und im Formular erhalten; „Gespeicherten Stand laden“ im Hinweis zum Datensatz verwirft sie.',
  "Check it in the record's notice.": 'Prüfen Sie es im Hinweis zum Datensatz.',
  "{field} is chosen from its list in the record's form: a cell searches, and this list cannot be searched.":
    '{field} wird im Formular des Datensatzes aus der Liste gewählt: In einer Zelle wird gesucht, und diese Liste lässt sich nicht durchsuchen.',
  "{field} is worked out by the record's form.": '{field} wird vom Formular des Datensatzes berechnet.',
  '{field} is not written from this form.': '{field} lässt sich über dieses Formular nicht ändern.',
  '{field} is changed once the record is created.': '{field} lässt sich ändern, sobald der Datensatz angelegt ist.',
  'You may read {field}, not change it.': 'Das Feld „{field}“ dürfen Sie lesen, aber nicht ändern.',
  '{field} is given when the record is created.': '{field} wird beim Anlegen des Datensatzes festgelegt.',
  "{field} is hidden in the record's form now.": '{field} ist im Formular des Datensatzes derzeit ausgeblendet.',
  '{field} has nowhere to move to.': '{field}: Es ist kein Wechsel möglich.',
  '{field} cannot move from {state}.': '{field}: Von „{state}“ aus ist kein Wechsel möglich.',
  "{field} cannot be changed now: the record's form holds it disabled.":
    '{field} lässt sich derzeit nicht ändern: Das Formular des Datensatzes sperrt das Feld.',
  'Created {record}': '{record} angelegt',
  'May have been saved': 'Möglicherweise gespeichert',
  'New record, under the page. F2 edits it; Tab past its last cell creates it and opens the next, and Enter creates it.':
    'Neuer Datensatz, unter der Liste. F2 bearbeitet ihn; die Tabulatortaste legt ihn nach der letzten Zelle an und öffnet den nächsten, die Eingabetaste legt ihn an.',
  '{title} {record}, created under the page, where it stays until the page is read again. Space opens it, and F2 edits it.':
    '{title} {record}, unter der Liste angelegt. Der Datensatz bleibt dort, bis die Liste neu geladen wird. Die Leertaste öffnet ihn, F2 bearbeitet ihn.',
  'No new row opens under it until it is checked.': 'Bis das geprüft ist, öffnet sich darunter keine neue Zeile.',
  'Saved {title} {record}.': '{title} {record} gespeichert.',
  'Created {title} {record}.': '{title} {record} angelegt.',
  'Not saved: {field} is to fix.': 'Nicht gespeichert. Bitte korrigieren: {field}.',
  "Not saved: {field} is to fix, and {fields} in the record's form.":
    'Nicht gespeichert. Bitte korrigieren: {field} in der Zeile, {fields} im Formular des Datensatzes.',
  "Not saved: {field} is to fix in the record's form.": 'Nicht gespeichert. Bitte im Formular des Datensatzes korrigieren: {field}.',
  "Not saved: {fields} are to fix in the record's form.": 'Nicht gespeichert. Bitte im Formular des Datensatzes korrigieren: {fields}.',

  // grid-keys.ts: read out on every cell the keyboard reaches, so short.
  'Space opens this record. Enter opens it and moves to it.': 'Leertaste öffnet den Datensatz. Eingabetaste öffnet ihn und wechselt dorthin.',
  'This record is open.': 'Dieser Datensatz ist geöffnet.',
  'Space or Enter opens this record and moves to it.': 'Leertaste oder Eingabetaste öffnet den Datensatz und wechselt dorthin.',
  'This record is open. Space or Enter moves to it.': 'Dieser Datensatz ist geöffnet. Leertaste oder Eingabetaste wechselt dorthin.',
  'Space ticks or unticks this box. Enter opens the record and moves to it.':
    'Leertaste kreuzt das Kästchen an oder wählt es ab. Eingabetaste öffnet den Datensatz und wechselt dorthin.',
  'This record is open. Space ticks or unticks this box.': 'Dieser Datensatz ist geöffnet. Leertaste kreuzt das Kästchen an oder wählt es ab.',
  'This record is open. Space ticks or unticks this box; Enter moves to it.':
    'Dieser Datensatz ist geöffnet. Leertaste kreuzt das Kästchen an oder wählt es ab; Eingabetaste wechselt zum Datensatz.',
  'Space or Enter asks to delete this record.': 'Leertaste oder Eingabetaste löscht den Datensatz nach Rückfrage.',
  'This record is open. Space or Enter asks to delete it.': 'Dieser Datensatz ist geöffnet. Leertaste oder Eingabetaste löscht ihn nach Rückfrage.',
  'F2 edits it.': 'F2 bearbeitet die Zelle.',
  "F2 edits it in the record's form.": 'F2 bearbeitet das Feld im Formular.',

  // use-grid-edit.ts
  'Creating the new record…': 'Der neue Datensatz wird angelegt…',
  'Saving {title} {record}…': '{title} {record} wird gespeichert…',
  'Opened {title} {record} as it is stored now: it changed since this page listed it.':
    '{title} {record} ist im jetzigen Stand geöffnet: Der Datensatz wurde geändert, nachdem die Liste geladen wurde.',
  '{field}, new record': '{field}, neuer Datensatz',
  '{field}, {title} {record}': '{field}, {title} {record}',

  // lookup-cell.ts
  '{field} keeps its answer.': '{field} bleibt unverändert.',
  '{field}: {said}': '{field}: {said}',

  // lookup-opens.ts
  'Open in {title}': 'In „{title}“ öffnen',
  'Open in {title} ({id})': 'In „{title}“ ({id}) öffnen',
  'Open {field} in {title}': '{field} in „{title}“ öffnen',
  'Open {field} in {title} ({id})': '{field} in „{title}“ ({id}) öffnen',
  '{title} does not show you this record.': 'In „{title}“ ist dieser Datensatz für Sie nicht sichtbar.',
} as const
