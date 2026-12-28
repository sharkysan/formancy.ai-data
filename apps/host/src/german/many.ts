/** Chosen records and actions over them. */
export const MANY = {
  // chosen-rows.ts
  'Nothing chosen.': 'Nichts ausgewählt.',
  '{n} chosen.': '{n} ausgewählt.',
  'The choice of {n} record was cleared: a choice is of the page shown.':
    'Die Auswahl von {n} Datensatz wurde aufgehoben, denn eine Auswahl gilt nur für die angezeigte Seite.',
  'The choice of {n} records was cleared: a choice is of the page shown.':
    'Die Auswahl von {n} Datensätzen wurde aufgehoben, denn eine Auswahl gilt nur für die angezeigte Seite.',
  '{records} is no longer on this page, so not chosen.': '{records} steht nicht mehr auf dieser Seite und ist daher nicht mehr ausgewählt.',
  '{records} are no longer on this page, so not chosen.': '{records} stehen nicht mehr auf dieser Seite und sind daher nicht mehr ausgewählt.',

  // choose-column.tsx
  Choose: 'Auswahl',
  'Choose {record}': '{record} auswählen',

  // selection-bar.tsx
  'Choose records first, with the boxes in the grid’s Choose column.': 'Wählen Sie zuerst Datensätze aus, mit den Kästchen in der Spalte „Auswahl“.',
  'There is nothing to clear.': 'Es gibt nichts aufzuheben.',
  'Chosen records': 'Ausgewählte Datensätze',
  'Choose every record on this page': 'Alle Datensätze auf dieser Seite auswählen',
  'Clear the choice': 'Auswahl aufheben',

  // chosen-region.tsx, chosen-change-region.tsx
  'Keep them|and change none': 'Nicht ändern',
  'Delete them': 'Löschen',
  'Change them': 'Ändern',

  // chosen-request.ts
  '{title} {record}: {said}': '{title} {record}: {said}',

  // chosen-deletion.ts
  'Delete the chosen…': 'Ausgewählte löschen…',
  'Each is deleted on its own, at the version this page read it at: one that cannot be deleted is named, and the others are deleted.':
    'Jeder Datensatz wird einzeln gelöscht, und zwar in der Version, die diese Seite gelesen hat. Lässt sich einer nicht löschen, wird er genannt, und die übrigen werden gelöscht.',
  'They are removed from the database for everyone who can see them. This page cannot bring them back.':
    'Die Datensätze werden aus der Datenbank gelöscht, und zwar für alle, die sie sehen können. Diese Seite kann sie nicht wiederherstellen.',
  'Other records that refer to one of them are deleted with it.': 'Andere Datensätze, die auf einen von ihnen verweisen, werden mit ihm gelöscht.',
  'Other records that refer to one of them keep their place and lose that reference.':
    'Andere Datensätze, die auf einen von ihnen verweisen, bleiben erhalten und verlieren diesen Verweis.',
  'One that other records still refer to is kept, and named.': 'Ein Datensatz, auf den andere noch verweisen, bleibt erhalten und wird genannt.',
  'Unsaved changes in these forms are discarded with the record they hold:':
    'Die ungespeicherten Änderungen in diesen Formularen werden mit ihrem Datensatz verworfen:',
  'None of the chosen records was deleted.': 'Keiner der ausgewählten Datensätze wurde gelöscht.',
  'It is not there any more: this deletion, or somebody else’s, deleted it.':
    'Der Datensatz ist nicht mehr vorhanden, gelöscht durch diesen Vorgang oder durch jemand anderen.',
  'It may have been deleted.': 'Der Datensatz wurde möglicherweise gelöscht.',
  '{title} {record} is still open in the detail, with work in its forms: Close the record discards it.':
    '{title} {record} ist noch geöffnet, mit ungespeicherten Änderungen in den Formularen. „Datensatz schließen“ verwirft sie.',
  'Not sent, so not deleted: {records}.': 'Nicht gesendet und daher nicht gelöscht: {records}.',
  'Not sent, so not deleted.': 'Nicht gesendet und daher nicht gelöscht.',
  '{found} of {all} records are not there any more: this deletion, or somebody else’s, deleted them.':
    '{found} von {all} Datensätzen sind nicht mehr vorhanden, gelöscht durch diesen Vorgang oder durch jemand anderen.',
  '{found} of {n} record is not there any more: this deletion, or somebody else’s, deleted it.':
    '{found} von {n} Datensatz ist nicht mehr vorhanden, gelöscht durch diesen Vorgang oder durch jemand anderen.',
  '{found} of {n} records is not there any more: this deletion, or somebody else’s, deleted it.':
    '{found} von {n} Datensätzen ist nicht mehr vorhanden, gelöscht durch diesen Vorgang oder durch jemand anderen.',
  '{kept} of {all} records is still stored, not deleted; whether the other was deleted is still unknown.':
    '{kept} von {all} Datensätzen ist noch gespeichert und nicht gelöscht. Ob der andere gelöscht wurde, ist weiterhin unbekannt.',
  '{kept} of {all} records is still stored, not deleted; whether the others were deleted is still unknown.':
    '{kept} von {all} Datensätzen ist noch gespeichert und nicht gelöscht. Ob die anderen gelöscht wurden, ist weiterhin unbekannt.',
  '{kept} of {all} records are still stored, not deleted; whether the other was deleted is still unknown.':
    '{kept} von {all} Datensätzen sind noch gespeichert und nicht gelöscht. Ob der andere gelöscht wurde, ist weiterhin unbekannt.',
  '{kept} of {all} records are still stored, not deleted; whether the others were deleted is still unknown.':
    '{kept} von {all} Datensätzen sind noch gespeichert und nicht gelöscht. Ob die anderen gelöscht wurden, ist weiterhin unbekannt.',
  'Delete {n} chosen {title} record?': '{n} ausgewählten Datensatz in „{title}“ löschen?',
  'Delete {n} chosen {title} records?': '{n} ausgewählte Datensätze in „{title}“ löschen?',
  'Delete {n} chosen {title} record': '{n} ausgewählten Datensatz in „{title}“ löschen',
  'Delete {n} chosen {title} records': '{n} ausgewählte Datensätze in „{title}“ löschen',
  'Deleted {done} of {n} record.': '{done} von {n} Datensatz gelöscht.',
  'Deleted {done} of {n} records.': '{done} von {n} Datensätzen gelöscht.',
  'Not deleted.': 'Nicht gelöscht.',
  'Still chosen after the deletion: {records}.': 'Nach dem Löschen noch ausgewählt: {records}.',

  // chosen-change.ts
  'Change the chosen…': 'Ausgewählte ändern…',
  'Fields to change': 'Felder, die geändert werden',
  'Tick each field to change: it is set to the value you give it in every chosen record, and one left empty is cleared.':
    'Kreuzen Sie jedes Feld an, das Sie ändern möchten. Es erhält in allen ausgewählten Datensätzen den Wert, den Sie eingeben. Ein leer gelassenes Feld wird geleert.',
  'Values to set, {renderer}': 'Neue Werte, {renderer}',
  'Reading the name of each record a lookup names…': 'Die Bezeichnungen der gewählten Optionen werden gelesen…',
  cleared: 'wird geleert',
  'Each is changed on its own, at the version this page read it at: one that cannot be changed is named, and the others are changed.':
    'Jeder Datensatz wird einzeln geändert, und zwar in der Version, die diese Seite gelesen hat. Lässt sich einer nicht ändern, wird er genannt, und die übrigen werden geändert.',
  'It is changed as a save of it alone would change it, at the version this page read it at.':
    'Der Datensatz wird geändert, als würden Sie ihn einzeln speichern, und zwar in der Version, die diese Seite gelesen hat.',
  'A field left empty is cleared: it holds no value once they are changed.':
    'Ein leer gelassenes Feld wird geleert: Nach der Änderung enthält es keinen Wert mehr.',
  'The open record is read again once it is changed, which discards the unsaved changes in these forms:':
    'Nach der Änderung wird der geöffnete Datensatz neu gelesen. Dabei werden die ungespeicherten Änderungen in diesen Formularen verworfen:',
  'None of the chosen records was changed.': 'Keiner der ausgewählten Datensätze wurde geändert.',
  'It has changed since you saw it: this change, or somebody else’s, changed it.':
    'Der Datensatz wurde inzwischen geändert, durch diesen Vorgang oder durch jemand anderen.',
  'A change of this record with the chosen records has not been answered yet; nothing was sent.':
    'Dieser Datensatz wird mit den ausgewählten Datensätzen geändert, und die Antwort steht noch aus. Es wurde nichts gesendet.',
  'The record is being read again after it was changed with the chosen records; nothing was sent.':
    'Der Datensatz wurde mit den ausgewählten Datensätzen geändert und wird gerade neu gelesen. Es wurde nichts gesendet.',
  '{title} {record} could not be read again after the change, so its forms were left at the version from before it:':
    '{title} {record} konnte nach der Änderung nicht neu gelesen werden. Die Formulare zeigen deshalb noch die Version davor:',
  '{label} moves from the state the record is in: if it may not move there, the record is named, and left as it was.':
    '{label}: Der Wechsel geht vom jetzigen Status des Datensatzes aus. Ist er nicht erlaubt, wird der Datensatz genannt und bleibt, wie er war.',
  '{label} moves from each record’s own state: one that may not move there is named, and left as it was.':
    '{label}: Der Wechsel geht bei jedem Datensatz von dessen jetzigem Status aus. Ist er nicht erlaubt, wird der Datensatz genannt und bleibt, wie er war.',
  '{label} cannot be changed here: the chosen record may not move from the state it is in.':
    '{label} lässt sich hier nicht ändern: Der ausgewählte Datensatz darf seinen jetzigen Status nicht verlassen.',
  '{label} cannot be changed here: none of the chosen records may move from the state it is in.':
    '{label} lässt sich hier nicht ändern: Keiner der ausgewählten Datensätze darf seinen jetzigen Status verlassen.',
  '{label}: {value}': '{label}: {value}',
  '{found} of {all} records have changed since this page read them: this change, or somebody else’s, changed them.':
    '{found} von {all} Datensätzen wurden inzwischen geändert, durch diesen Vorgang oder durch jemand anderen.',
  '{found} of {n} record has changed since this page read it: this change, or somebody else’s, changed it.':
    '{found} von {n} Datensatz wurde inzwischen geändert, durch diesen Vorgang oder durch jemand anderen.',
  '{found} of {n} records has changed since this page read it: this change, or somebody else’s, changed it.':
    '{found} von {n} Datensätzen wurde inzwischen geändert, durch diesen Vorgang oder durch jemand anderen.',
  '{n} of {n} record cannot be found any more.': '{n} von {n} Datensatz nicht mehr gefunden.',
  '{n} of {n} records cannot be found any more.': '{n} von {n} Datensätzen nicht mehr gefunden.',
  '{gone} of {all} records cannot be found any more; whether the other was changed is still unknown.':
    '{gone} von {all} Datensätzen nicht mehr gefunden. Ob der andere geändert wurde, ist weiterhin unbekannt.',
  '{gone} of {all} records cannot be found any more; whether the others were changed is still unknown.':
    '{gone} von {all} Datensätzen nicht mehr gefunden. Ob die anderen geändert wurden, ist weiterhin unbekannt.',
  '{kept} of {all} records is still at the version this page read, not changed; {gone} cannot be found any more.':
    '{kept} von {all} Datensätzen hat noch die Version, die diese Seite gelesen hat, und wurde nicht geändert. Nicht mehr gefunden: {gone}.',
  '{kept} of {all} records are still at the version this page read, not changed; {gone} cannot be found any more.':
    '{kept} von {all} Datensätzen haben noch die Version, die diese Seite gelesen hat, und wurden nicht geändert. Nicht mehr gefunden: {gone}.',
  '{kept} of {all} records is still at the version this page read, not changed; whether the other was changed is still unknown.':
    '{kept} von {all} Datensätzen hat noch die Version, die diese Seite gelesen hat, und wurde nicht geändert. Ob der andere geändert wurde, ist weiterhin unbekannt.',
  '{kept} of {all} records is still at the version this page read, not changed; whether the others were changed is still unknown.':
    '{kept} von {all} Datensätzen hat noch die Version, die diese Seite gelesen hat, und wurde nicht geändert. Ob die anderen geändert wurden, ist weiterhin unbekannt.',
  '{kept} of {all} records are still at the version this page read, not changed; whether the other was changed is still unknown.':
    '{kept} von {all} Datensätzen haben noch die Version, die diese Seite gelesen hat, und wurden nicht geändert. Ob der andere geändert wurde, ist weiterhin unbekannt.',
  '{kept} of {all} records are still at the version this page read, not changed; whether the others were changed is still unknown.':
    '{kept} von {all} Datensätzen haben noch die Version, die diese Seite gelesen hat, und wurden nicht geändert. Ob die anderen geändert wurden, ist weiterhin unbekannt.',
  '{kept} of {all} records is still at the version this page read, not changed; {gone} cannot be found any more; whether the other was changed is still unknown.':
    '{kept} von {all} Datensätzen hat noch die Version, die diese Seite gelesen hat, und wurde nicht geändert. Nicht mehr gefunden: {gone}. Ob der letzte geändert wurde, ist weiterhin unbekannt.',
  '{kept} of {all} records is still at the version this page read, not changed; {gone} cannot be found any more; whether the others were changed is still unknown.':
    '{kept} von {all} Datensätzen hat noch die Version, die diese Seite gelesen hat, und wurde nicht geändert. Nicht mehr gefunden: {gone}. Ob die übrigen geändert wurden, ist weiterhin unbekannt.',
  '{kept} of {all} records are still at the version this page read, not changed; {gone} cannot be found any more; whether the other was changed is still unknown.':
    '{kept} von {all} Datensätzen haben noch die Version, die diese Seite gelesen hat, und wurden nicht geändert. Nicht mehr gefunden: {gone}. Ob der letzte geändert wurde, ist weiterhin unbekannt.',
  '{kept} of {all} records are still at the version this page read, not changed; {gone} cannot be found any more; whether the others were changed is still unknown.':
    '{kept} von {all} Datensätzen haben noch die Version, die diese Seite gelesen hat, und wurden nicht geändert. Nicht mehr gefunden: {gone}. Ob die übrigen geändert wurden, ist weiterhin unbekannt.',
  'Change {n} chosen {title} record?': '{n} ausgewählten Datensatz in „{title}“ ändern?',
  'Change {n} chosen {title} records?': '{n} ausgewählte Datensätze in „{title}“ ändern?',
  'Change {n} chosen {title} record': '{n} ausgewählten Datensatz in „{title}“ ändern',
  'Change {n} chosen {title} records': '{n} ausgewählte Datensätze in „{title}“ ändern',
  'Changed {done} of {n} record.': '{done} von {n} Datensatz geändert.',
  'Changed {done} of {n} records.': '{done} von {n} Datensätzen geändert.',
  'Not changed': 'Nicht geändert',
  'Not changed.': 'Nicht geändert.',
  'It may have been changed.': 'Der Datensatz wurde möglicherweise geändert.',
  'Not sent, so not changed: {records}.': 'Nicht gesendet und daher nicht geändert: {records}.',
  'Not sent, so not changed.': 'Nicht gesendet und daher nicht geändert.',
  'Still chosen after the change: {records}.': 'Nach der Änderung noch ausgewählt: {records}.',
  'It is still at the version you saw.': 'Der Datensatz hat noch die Version, die Sie gesehen haben.',
  'Whether it was changed is still unknown.': 'Ob der Datensatz geändert wurde, ist weiterhin unbekannt.',
  'Changing…': 'Wird geändert…',

  // running.ts
  'Continue|to the confirmation': 'Weiter',
  'It runs in the database, over this record. This page cannot take it back.':
    'Die Aktion wird in der Datenbank für diesen Datensatz ausgeführt. Diese Seite kann sie nicht rückgängig machen.',
  'It runs in the database, over each of these records, in one transaction: if one is refused, none of them is changed. This page cannot take it back.':
    'Die Aktion wird in der Datenbank für alle diese Datensätze in einem Schritt ausgeführt: Wird sie für einen abgelehnt, wird keiner geändert. Diese Seite kann sie nicht rückgängig machen.',
  'Nothing was done to any of the chosen records: a run over them changes every one or none.':
    'Keiner der ausgewählten Datensätze wurde geändert: Die Aktion ändert entweder alle oder keinen.',
  'The record is read again once it has run, which discards the unsaved changes in these forms:':
    'Nach der Aktion wird der Datensatz neu gelesen. Dabei werden die ungespeicherten Änderungen in diesen Formularen verworfen:',
  'Running…': 'Wird ausgeführt…',
  'An action on this record has not been answered yet; nothing was sent.':
    'Eine Aktion für diesen Datensatz ist noch nicht beantwortet. Es wurde nichts gesendet.',
  'The record is being read again after an action ran on it; nothing was sent.':
    'Der Datensatz wird nach einer Aktion gerade neu gelesen. Es wurde nichts gesendet.',
  'Done.': 'Erledigt.',
  '{names}, {next}': '{names}, {next}',
  '{label}: {n} record': '{label}: {n} Datensatz',
  '{label}: {n} records': '{label}: {n} Datensätze',
  '{label}: {title} {record}': '{label}: {title} {record}',
  'It ran over {n} record.': 'Ausgeführt für {n} Datensatz.',
  'It ran over {n} records.': 'Ausgeführt für {n} Datensätze.',
  'The database shows it has not run: every record is still at the version you read.':
    'Die Datenbank zeigt, dass die Aktion nicht ausgeführt wurde: Jeder Datensatz hat noch die Version, die Sie gelesen haben.',
  'The database shows it has not run: the record is still at the version you read.':
    'Die Datenbank zeigt, dass die Aktion nicht ausgeführt wurde: Der Datensatz hat noch die Version, die Sie gelesen haben.',
  'It ran, or every record was changed since you read it.': 'Die Aktion wurde ausgeführt, oder jeder Datensatz wurde inzwischen anders geändert.',
  'It ran, or the record was changed since you read it.': 'Die Aktion wurde ausgeführt, oder der Datensatz wurde inzwischen anders geändert.',
  'It did not run, since a run changes every record or none; some of these records were changed or deleted since you read them.':
    'Die Aktion wurde nicht ausgeführt, denn sie ändert entweder alle Datensätze oder keinen. Einige dieser Datensätze wurden inzwischen geändert oder gelöscht.',
  'None of these records is there any more.': 'Keiner dieser Datensätze ist noch vorhanden.',
  'Whether it ran is still unknown.': 'Ob die Aktion ausgeführt wurde, ist weiterhin unbekannt.',
  'The record was not read.': 'Der Datensatz wurde nicht gelesen.',

  // action-region.tsx
  'Read the page again': 'Seite der Liste neu laden',
  '{label}, {renderer}': '{label}, {renderer}',
  'Keep it|and run nothing': 'Nicht ausführen',
  'Run it': 'Ausführen',
  'It ran, and the record could not be read again: {message}': 'Die Aktion wurde ausgeführt, aber der Datensatz konnte nicht neu gelesen werden: {message}',
  'Not run': 'Nicht ausgeführt',
  'It is about {records}.': 'Es geht um {records}.',
  'It may have run': 'Möglicherweise ausgeführt',
  'Check whether it ran': 'Ausführung prüfen',
  'Run it again': 'Noch einmal ausführen',

  // operations.ts
  Read: 'Lesen',
  Create: 'Anlegen',
  Update: 'Ändern',
} as const
