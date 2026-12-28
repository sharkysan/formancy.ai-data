/** A record's rows, Drill down and deleting one record. */
export const ROWS = {
  // children.tsx, one-child.tsx, opened-said.ts
  '{title} rows are listed once this {parent} is saved.': '{title}: Die Zeilen erscheinen, sobald „{parent}“ gespeichert ist.',
  'For {parent} {record}': 'Zu {parent} {record}',
  'Delete {title}': '{title} löschen',
  '{title} is added once this {parent} is saved.': '{title}: Sie können den Eintrag hinzufügen, sobald „{parent}“ gespeichert ist.',
  'Loading {title}.': '{title} wird geladen.',
  'This {parent} has no {title} yet.': '{title}: Zum Datensatz „{parent}“ gibt es noch keinen Eintrag.',
  'This {parent} has no {title}.': '{title}: Zum Datensatz „{parent}“ gibt es keinen Eintrag.',
  'Add {title}': '{title} hinzufügen',
  'A new {title}, for {parent} {record}.': '{title} (neu), zu {parent} {record}.',

  // child-title.ts, child-forms.ts, trail.tsx
  '{title}, {field}': '{title}, {field}',
  '{form} is not one of your forms.': '{form} gehört nicht zu Ihren Formularen.',
  Breadcrumb: 'Navigationspfad',
  'Show all {n} levels': 'Alle {n} Ebenen anzeigen',

  // together.tsx
  'Changed by someone else since it was read: Save refuses this row unless you load it as stored.':
    'Diese Zeile wurde inzwischen von jemand anderem geändert. Beim Speichern wird sie abgelehnt, bis Sie sie neu laden.',
  'Change|of a row': 'Änderung',
  'New {title} {n}': '{title} (neu {n})',
  'Added {row}: it is saved with the {parent}.': '{row} hinzugefügt. Gespeichert wird die Zeile zusammen mit dem Datensatz „{parent}“.',
  'Loaded {row} as stored. Your changes to it were discarded.': '{row} neu geladen. Ihre Änderungen daran wurden verworfen.',
  Remove: 'Entfernen',
  'Remove {row}': '{row} entfernen',
  'Undo remove': 'Zurückholen',
  'Undo remove {row}': '{row} zurückholen',
  'For the new {parent}': 'Zum neuen Datensatz „{parent}“',
  'Go to Save': 'Zum Speichern',
  'Load this line': 'Zeile neu laden',

  // rows-said.ts
  'To be deleted': 'Zum Löschen vorgemerkt',
  New: 'Neu',
  'Changed by someone else': 'Von jemand anderem geändert',
  Changed: 'Geändert',
  '{n} {title} row added': '{n} Zeile in „{title}“ hinzugefügt',
  '{n} {title} rows added': '{n} Zeilen in „{title}“ hinzugefügt',
  '{n} {title} row changed': '{n} Zeile in „{title}“ geändert',
  '{n} {title} rows changed': '{n} Zeilen in „{title}“ geändert',
  '{n} {title} row deleted': '{n} Zeile in „{title}“ gelöscht',
  '{n} {title} rows deleted': '{n} Zeilen in „{title}“ gelöscht',
  '{n} {title} row to be deleted': '{n} Zeile in „{title}“ zum Löschen vorgemerkt',
  '{n} {title} rows to be deleted': '{n} Zeilen in „{title}“ zum Löschen vorgemerkt',
  '{n} changed': '{n} geändert',
  '{n} deleted': '{n} gelöscht',
  '{n} to be deleted': '{n} zum Löschen vorgemerkt',
  'Saved the {parent}.': '{parent} gespeichert.',
  'Saved the {parent}: {changes}.': '{parent} gespeichert: {changes}.',
  '{n} {title} row': '{n} Zeile in „{title}“',
  '{n} {title} rows': '{n} Zeilen in „{title}“',
  'Created with {rows}.': 'Mit {rows} angelegt.',
  'Created record {record} with {rows}.': 'Datensatz {record} mit {rows} angelegt.',
  '{record} with {changes}': '{record} ({changes})',
  'each {parent} holds {amount}.': 'Je {parent} gibt es {amount}.',
  'each {parent} holds {amount}, so none can be added.': 'Je {parent} gibt es {amount}, deshalb lässt sich keine weitere hinzufügen.',
  'each {parent} holds {amount}, so none can be removed.': 'Je {parent} gibt es {amount}, deshalb lässt sich keine entfernen.',
  'each {parent} holds {amount}, so none can be restored.': 'Je {parent} gibt es {amount}, deshalb lässt sich keine zurückholen.',
  'each {parent} holds {amount}, so none can be added or removed.': 'Je {parent} gibt es {amount}, deshalb lässt sich keine hinzufügen oder entfernen.',
  'each {parent} holds {amount}, so none can be added or restored.': 'Je {parent} gibt es {amount}, deshalb lässt sich keine hinzufügen oder zurückholen.',
  'each {parent} holds {amount}, so none can be removed or restored.': 'Je {parent} gibt es {amount}, deshalb lässt sich keine entfernen oder zurückholen.',
  'each {parent} holds {amount}, so none can be added or removed or restored.':
    'Je {parent} gibt es {amount}, deshalb lässt sich keine hinzufügen, entfernen oder zurückholen.',
  'You may only read them here.': 'Sie dürfen die Zeilen hier nur lesen.',
  'You may not add them here.': 'Sie dürfen hier keine Zeilen hinzufügen.',
  'You may not add or remove them here.': 'Sie dürfen hier keine Zeilen hinzufügen oder entfernen.',
  'You may not remove saved rows here.': 'Gespeicherte Zeilen dürfen Sie hier nicht entfernen.',
  'Loading {title} rows.': '{title}: Zeilen werden geladen.',
  '{n} {title} row: more than each {parent} holds through this form, at most {max}, so they are read only here.':
    '{title}: {n} Zeile. Das ist mehr, als dieses Formular je {parent} zulässt (höchstens {max}). Sie können hier deshalb nur lesen.',
  '{n} {title} rows: more than each {parent} holds through this form, at most {max}, so they are read only here.':
    '{title}: {n} Zeilen. Das sind mehr, als dieses Formular je {parent} zulässt (höchstens {max}). Sie können sie hier deshalb nur lesen.',
  'exactly {n}': 'genau {n}',
  'at most {n}': 'höchstens {n}',
  '{min} to {max}': '{min} bis {max}',
  '{n} {title} row; {holds}': '{title}: {n} Zeile. {holds}',
  '{n} {title} rows; {holds}': '{title}: {n} Zeilen. {holds}',
  'The rows in the save still out can be removed once it is answered.':
    'Zeilen, die gerade gespeichert werden, lassen sich erst entfernen, wenn der Server geantwortet hat.',
  '{changes}. Saved with the {parent}.': '{changes}. Gespeichert wird das zusammen mit dem Datensatz „{parent}“.',
  'Each {parent} holds at least {n} {title} row; this save would leave it {held}.':
    'Je {parent} gibt es mindestens {n} Zeile in „{title}“; nach diesem Speichern wären es {held}.',
  'Each {parent} holds at least {n} {title} rows; this save would leave it {held}.':
    'Je {parent} gibt es mindestens {n} Zeilen in „{title}“; nach diesem Speichern wären es {held}.',
  'Each {parent} holds at most {n} {title} row; this save would leave it {held}.':
    'Je {parent} gibt es höchstens {n} Zeile in „{title}“; nach diesem Speichern wären es {held}.',
  'Each {parent} holds at most {n} {title} rows; this save would leave it {held}.':
    'Je {parent} gibt es höchstens {n} Zeilen in „{title}“; nach diesem Speichern wären es {held}.',

  // save-set.ts
  '{title} {record} was deleted by someone else: your change to it was discarded.':
    '{title} {record} wurde von jemand anderem gelöscht. Ihre Änderung daran wurde verworfen.',

  // deletion.ts, delete-confirm.tsx, delete-outcome.tsx, delete-column.tsx
  'It is removed from the database for everyone who can see it. This page cannot bring it back.':
    'Der Datensatz wird für alle, die ihn sehen können, aus der Datenbank gelöscht. Von dieser Seite aus lässt sich das nicht rückgängig machen.',
  'Other records that refer to it are deleted with it.': 'Andere Datensätze, die auf ihn verweisen, werden mitgelöscht.',
  'Other records that refer to it keep their place and lose that reference.':
    'Andere Datensätze, die auf ihn verweisen, bleiben bestehen und verlieren diesen Verweis.',
  'If other records still refer to it, the database keeps it and nothing is deleted.':
    'Verweisen noch andere Datensätze auf ihn, behält ihn die Datenbank, und es wird nichts gelöscht.',
  'Unsaved changes in these forms are discarded with it:': 'Damit werden auch die ungespeicherten Änderungen in diesen Formularen verworfen:',
  'Deleting…': 'Wird gelöscht…',
  'This form cannot find the record any more: it was deleted, or is no longer one you may see.':
    'Dieses Formular findet den Datensatz nicht mehr: Er wurde gelöscht, oder Sie dürfen ihn nicht mehr sehen.',
  'A deletion of this record has not been answered yet; nothing was sent.':
    'Das Löschen dieses Datensatzes hat der Server noch nicht beantwortet. Es wurde nichts gesendet.',
  'A save of this record has not been answered yet.': 'Das Speichern dieses Datensatzes hat der Server noch nicht beantwortet.',
  'Delete {title} {record}?': '{title} {record} löschen?',
  'Deleted {title} {record}.': '{title} {record} gelöscht.',
  'Closed {title} {record}.': '{title} {record} geschlossen.',
  'It is still stored, at the version you saw.': 'Der Datensatz ist noch gespeichert, so wie Sie ihn gesehen haben.',
  'It is still stored, and has changed since you saw it.': 'Der Datensatz ist noch gespeichert und wurde geändert, seit Sie ihn gesehen haben.',
  'Whether it was deleted is still unknown.': 'Ob der Datensatz gelöscht wurde, ist weiterhin nicht bekannt.',
  'The check could not tell.': 'Die Prüfung konnte das nicht klären.',
  'Delete it': 'Löschen',
  'Cannot find {title} {record}': '{title} {record} nicht gefunden',
  'It may have been deleted': 'Der Datensatz wurde möglicherweise gelöscht',
  'Check whether it was deleted': 'Prüfen, ob er gelöscht wurde',
  'Delete it again': 'Erneut löschen',
  'Delete {title} {record}': '{title} {record} löschen',
} as const
