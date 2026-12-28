/** A record's form: its save, its undo, its steps and what became of them. */
export const RECORD = {
  // session.ts
  'Saved.': 'Gespeichert.',
  'The previous save has not been answered yet. This press sent nothing: press Save again once it has.':
    'Das letzte Speichern ist noch nicht beantwortet. Es wurde nichts gesendet: Drücken Sie noch einmal „Speichern“, sobald die Antwort da ist.',
  'Changes made while it was saving are still in the form, not saved.':
    'Was Sie während des Speicherns geändert haben, steht noch im Formular und ist nicht gespeichert.',
  'The save sent before this form was replaced:': 'Antwort auf das Speichern im vorherigen Formular:',
  'A row saved with it has answers to fix first: it is open in its tab.':
    'In einer Zeile, die mit dem Datensatz gespeichert wird, sind zuerst Angaben zu korrigieren. Sie ist in ihrer Registerkarte geöffnet.',
  'Nothing was sent: the last save may have been stored. Check whether it was saved first.':
    'Es wurde nichts gesendet: Beim letzten Mal wurde möglicherweise schon gespeichert. Prüfen Sie zuerst, ob gespeichert wurde.',
  'This save was not stored: the record has changed since it was read, perhaps by the save before it, which may have been stored. Check whether it was saved.':
    'Dieses Mal wurde nicht gespeichert: Der Datensatz wurde inzwischen geändert, vielleicht durch das Speichern davor, das möglicherweise erfolgreich war. Prüfen Sie, ob gespeichert wurde.',
  'This form has no save whose outcome is unknown.': 'In diesem Formular gibt es kein Speichern, dessen Ausgang unbekannt ist.',
  'There is no saved record to load: this form has not been saved yet.':
    'Es gibt keinen gespeicherten Stand zum Laden: Dieses Formular wurde noch nicht gespeichert.',
  'There is no saved record to read again.': 'Es gibt keinen gespeicherten Datensatz, der neu geladen werden kann.',

  // pane.tsx
  'Your changes are still in the form.': 'Ihre Änderungen stehen noch im Formular.',
  'Loaded the saved record. Your changes were discarded.': 'Der gespeicherte Stand wurde geladen. Ihre Änderungen wurden verworfen.',
  'Loaded the saved record.': 'Der gespeicherte Stand wurde geladen.',
  'Read the record again at its new version. The changes to its rows are kept, each at the version it was read at: press Save to store them.':
    'Der Datensatz wurde neu geladen. Ihre Änderungen an seinen Zeilen sind noch da, aber noch nicht gespeichert: Drücken Sie „Speichern“. Hat inzwischen jemand anderes eine dieser Zeilen geändert, wird sie dabei abgelehnt.',
  'Read the record again at its new version, and discarded what you typed into it. The changes to its rows are kept, each at the version it was read at: press Save to store them.':
    'Der Datensatz wurde neu geladen, und was Sie darin eingegeben hatten, wurde verworfen. Ihre Änderungen an seinen Zeilen sind noch da, aber noch nicht gespeichert: Drücken Sie „Speichern“. Hat inzwischen jemand anderes eine dieser Zeilen geändert, wird sie dabei abgelehnt.',
  'Keep my line changes': 'Meine Änderungen an den Zeilen behalten',

  // detail.tsx, and master-panes.ts
  'No record open': 'Kein Datensatz geöffnet',
  'Next version of {record}': 'Nächste Version von {record}',
  'Back {place}': 'Zurück {place}',
  'to the records': 'zu den Datensätzen',
  'Go to its row': 'Zur Zeile in der Liste',
  'Duplicate record': 'Datensatz kopieren',
  Duplicate: 'Kopieren',
  'Change from a date': 'Ab einem Datum ändern',
  'Delete record': 'Datensatz löschen',
  'Close record': 'Datensatz schließen',
  'Choose a row under Records, or press New record.': 'Wählen Sie eine Zeile unter „Datensätze“ oder drücken Sie „Neuer Datensatz“.',
  'Choose a row under Records.': 'Wählen Sie eine Zeile unter „Datensätze“.',
  '{space} opens a row. {enter} opens it and moves here.': '{space} öffnet eine Zeile. {enter} öffnet sie und wechselt hierher.',
  Space: 'Leertaste',
  Enter: 'Eingabetaste',

  // record-bar.tsx
  'Record token': 'Kennung des Datensatzes',
  Load: 'Laden',
  'For example {one} for the record called 38, or {two} for the one called 1, 2.': 'Zum Beispiel {one} für den Datensatz 38 oder {two} für den Datensatz 1, 2.',

  // angular-mount.tsx
  'The Angular renderer did not start: {problem}': 'Das Formular in Angular konnte nicht gestartet werden: {problem}',

  // unknown-notice.tsx
  'Press Save to enter it again.': 'Drücken Sie „Speichern“, um den Datensatz noch einmal zu erfassen.',
  'It could not be checked: {why} Whether the save was stored is still unknown.':
    'Das konnte nicht geprüft werden: {why} Ob gespeichert wurde, ist weiterhin unbekannt.',
  'Not in the record yet. Saving again is safe: press Save; it is stored at most once.':
    'Im Datensatz steht es noch nicht. Sie können bedenkenlos noch einmal „Speichern“ drücken: Es wird höchstens einmal gespeichert.',
  'The record has changed since it was read, by this save or by someone else.':
    'Der Datensatz wurde inzwischen geändert, durch dieses Speichern oder durch jemand anderen.',
  'A record with this key is stored, record {record}. Load it to see whether it holds what was entered here.':
    'Ein Datensatz mit diesem Schlüssel ist gespeichert, Datensatz {record}. Laden Sie ihn, um zu sehen, ob er enthält, was hier eingegeben wurde.',
  'This form cannot find a record with its key. Saving it again is safe: the key stops a second copy.':
    'Dieses Formular findet keinen Datensatz mit diesem Schlüssel. Sie können bedenkenlos noch einmal speichern: Der Schlüssel verhindert, dass der Datensatz doppelt angelegt wird.',
  'This form cannot tell: the answer was lost before the server could say which record it made. Check by your own means; entering it again may store it twice.':
    'Das lässt sich hier nicht feststellen: Die Antwort ging verloren, bevor der Server mitteilen konnte, welchen Datensatz er angelegt hat. Prüfen Sie es auf anderem Weg; noch einmal erfasst, ist der Datensatz möglicherweise doppelt gespeichert.',
  'This form cannot tell: the database numbers new records. Check by your own means; entering it again may store it twice.':
    'Das lässt sich hier nicht feststellen: Die Nummern neuer Datensätze vergibt die Datenbank. Prüfen Sie es auf anderem Weg; noch einmal erfasst, ist der Datensatz möglicherweise doppelt gespeichert.',
  'It may have been saved': 'Möglicherweise gespeichert',
  'Check whether it was saved': 'Prüfen, ob gespeichert wurde',
  'Enter it again anyway': 'Trotzdem noch einmal erfassen',
  'Only if you have checked that it is not stored: entering it again may store it twice.':
    'Nur wenn Sie geprüft haben, dass der Datensatz nicht gespeichert ist: Noch einmal erfasst, ist er möglicherweise doppelt gespeichert.',
  'Allow saving it again': 'Erneutes Speichern zulassen',

  // last-save.ts and last-save-line.tsx
  'Nothing was sent.': 'Es wurde nichts gesendet.',
  'Last save': 'Zuletzt gespeichert',

  // take-back.ts
  'The rows saved with it cannot be put back.': 'Die Änderungen an seinen Zeilen können nicht rückgängig gemacht werden.',
  'A version that has ended cannot be put back.': 'Änderungen an einer beendeten Version können nicht rückgängig gemacht werden.',
  'You may not read {field}, so it cannot be put back.': 'Sie dürfen das Feld {field} nicht lesen, deshalb kann die Änderung nicht rückgängig gemacht werden.',
  'You cannot move it back from {state}.': 'Aus dem Status {state} können Sie nicht zurückwechseln.',
  'its rows': 'seine Zeilen',
  '{fields} and {n} more|one': '{fields} und {n} weiteres',
  '{fields} and {n} more': '{fields} und {n} weitere',
  '{title} {record} ({fields})': '{title} {record} ({fields})',
  'Saved {record}.': '{record} gespeichert.',
  'Taken back: {record}.': 'Rückgängig gemacht: {record}.',
  'Taking it back…': 'Wird rückgängig gemacht…',
  'Taken back.': 'Rückgängig gemacht.',
  'What was typed since is still in the form, not saved.': 'Was seitdem eingegeben wurde, steht noch im Formular und ist nicht gespeichert.',
  'Not taken back: this record has changed since.': 'Nicht rückgängig gemacht: Der Datensatz wurde inzwischen geändert.',
  'Loading it drops what is typed and not saved.': 'Beim Laden geht verloren, was eingegeben und nicht gespeichert ist.',
  'It may have been taken back: the answer was lost.': 'Möglicherweise wurde es rückgängig gemacht: Die Antwort ging verloren.',
  'Check whether it was taken back': 'Prüfen, ob es rückgängig gemacht wurde',
  'Undo waits for the answer to what was sent last.': 'Rückgängig machen können Sie erst, wenn der Server geantwortet hat.',
  '{field}: {problems}': '{field}: {problems}',
  'Not taken back.': 'Nicht rückgängig gemacht.',
  'It could not be checked: {why} Whether it was taken back is still unknown.':
    'Das konnte nicht geprüft werden: {why} Ob es rückgängig gemacht wurde, ist weiterhin unbekannt.',
  'Not in the record yet. You can press Undo again.': 'Im Datensatz steht es noch nicht. Sie können noch einmal „Rückgängig“ drücken.',
  'The record has changed since, by this Undo or by someone else.':
    'Der Datensatz wurde inzwischen geändert, durch dieses Rückgängigmachen oder durch jemand anderen.',

  // state-step.ts
  'Mark as {state}': 'Als {state} markieren',
  'Save and mark as {state}': 'Speichern und als {state} markieren',
  'Mark as {state}?': 'Als {state} markieren?',
  'Save and mark as {state}?': 'Speichern und als {state} markieren?',
  'Mark it as {state}': 'Ja, als {state} markieren',
  'Save and mark it as {state}': 'Ja, speichern und als {state} markieren',
  'Marked as {state}.': 'Als {state} markiert.',
  '{field} goes from {from} to {to}, and the record is saved at once.': '{field} wechselt von {from} zu {to}, und der Datensatz wird sofort gespeichert.',
  'You cannot move it straight back.': 'Sie können nicht direkt zurückwechseln.',
  'Your other changes to the record are saved with it.': 'Ihre anderen Änderungen am Datensatz werden mitgespeichert.',

  // use-master-record.ts
  'Both forms are empty, for a new record.': 'Beide Formulare sind leer und bereit für einen neuen Datensatz.',
  'The form is empty, for a new record.': 'Das Formular ist leer und bereit für einen neuen Datensatz.',
  'Loaded record {record} into both forms.': 'Datensatz {record} in beide Formulare geladen.',
  'Loaded record {record} into the form.': 'Datensatz {record} in das Formular geladen.',

  // next-version.ts
  'The form holds the next version of {record}: give the date it starts, change what changes, and save. Saving ends this version on that date.':
    'Das Formular enthält die nächste Version von {record}: Geben Sie das Datum an, ab dem sie gilt, ändern Sie, was sich ändert, und speichern Sie. Damit endet die bisherige Version an diesem Datum.',
  'Both forms hold the next version of {record}: give the date it starts, change what changes, and save. Saving ends this version on that date.':
    'Beide Formulare enthalten die nächste Version von {record}: Geben Sie das Datum an, ab dem sie gilt, ändern Sie, was sich ändert, und speichern Sie. Damit endet die bisherige Version an diesem Datum.',

  // duplicate.ts
  'Copied {record} into the form, for a new record.': '{record} als Vorlage für einen neuen Datensatz in das Formular kopiert.',
  'Copied {record} into both forms, for a new record.': '{record} als Vorlage für einen neuen Datensatz in beide Formulare kopiert.',
  'Copied {record} into the form, for a new record. Not copied: {fields}.':
    '{record} als Vorlage für einen neuen Datensatz in das Formular kopiert. Nicht kopiert: {fields}.',
  'Copied {record} into both forms, for a new record. Not copied: {fields}.':
    '{record} als Vorlage für einen neuen Datensatz in beide Formulare kopiert. Nicht kopiert: {fields}.',

  // form-view.tsx, and panes.ts
  Both: 'Beide',
  'Record {record} is not on this page.': 'Datensatz {record} ist nicht auf dieser Seite.',
  'Showing Both.': 'Beide werden angezeigt.',
  'Showing {renderer}.': '{renderer} wird angezeigt.',

  // split.tsx
  'Records {records}%, the record {record}%': 'Datensätze {records} %, Datensatz {record} %',
  "Records {records}% of the window's height": 'Datensätze {records} % der Fensterhöhe',
} as const
