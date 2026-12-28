/** The page around the forms: signing in, the list of forms, Display and the notice before leaving. */
export const FRAME = {
  // host.tsx
  'Formancy Data host: published forms, their records and their rows': 'Formancy Data: Formulare mit ihren Datensätzen und Zeilen',
  'Skip to the workspace': 'Zum Arbeitsbereich springen',
  'The host page': 'Die Host-Seite',
  'What a host application’s people see: the forms they may read, their records in a grid, and each record drawn by {react} and {angular} through {client}. Every answer is the data server’s.':
    'Was die Benutzer einer Host-Anwendung sehen: die Formulare, die sie lesen dürfen, deren Datensätze in einer Tabelle und jeden Datensatz als Formular, dargestellt mit {react} und {angular} über {client}. Jede Antwort kommt vom Datenserver.',
  'You are signed in, but the rest of this page could not be loaded. Reload the page and sign in again.':
    'Sie sind angemeldet, aber der Rest dieser Seite konnte nicht geladen werden. Laden Sie die Seite neu und melden Sie sich noch einmal an.',
  'Legal notice': 'Impressum',
  Privacy: 'Datenschutz',
  'Formancy Data is source-available, not open source. The formancy packages it renders with are Apache-2.0.':
    'Der Quelltext von Formancy Data ist einsehbar, Open Source ist es nicht. Die formancy-Pakete darin stehen unter Apache-2.0.',
  '“formancy” is a trademark registered in Switzerland and applied for in the European Union.':
    '„formancy“ ist eine in der Schweiz eingetragene und in der Europäischen Union angemeldete Marke.',

  // language-choice.tsx
  Language: 'Sprache',

  // sign-in.tsx
  'Sign in': 'Anmelden',
  'In a real host the application’s own session supplies the token, and the person never sees it. This page has no session, so paste a token your host issued.':
    'In einer echten Host-Anwendung liefert deren eigene Sitzung das Token, und niemand bekommt es zu sehen. Diese Seite hat keine Sitzung: Fügen Sie ein Token ein, das Ihr Host ausgestellt hat.',
  'Host token': 'Token des Hosts',
  "The token is held in this tab's memory and sent only to this page's server, in the Authorization header. It is not written to storage, a cookie or the address, and reloading the page signs you out.":
    'Das Token bleibt im Speicher dieses Tabs und geht nur an den Server dieser Seite, im Authorization-Header. Es wird weder im Browser gespeichert noch in ein Cookie oder in die Adresse geschrieben. Wenn Sie die Seite neu laden, sind Sie abgemeldet.',
  'Asking the server for your forms…': 'Ihre Formulare werden beim Server abgefragt…',

  // persona-sign-in.tsx, demo.ts
  'Choose who to be. A data server and a PostgreSQL database of your own start on Cloudflare, with sample sales data of the tenants these people work in. They stop {idle} minutes after your last request, and {most} minutes after they started at the latest, and everything you changed goes with them.':
    'Wählen Sie, wer Sie sein möchten. Auf Cloudflare starten ein eigener Datenserver und eine eigene PostgreSQL-Datenbank für Sie, mit Beispieldaten aus dem Verkauf der Firmen, in denen diese Personen arbeiten. Beide enden {idle} Minuten nach Ihrer letzten Anfrage, spätestens aber {most} Minuten nach dem Start, und mit ihnen alles, was Sie geändert haben.',
  'Starting your own server and database: the first start takes a few seconds.':
    'Ihr eigener Server und Ihre eigene Datenbank starten: Beim ersten Mal dauert das einige Sekunden.',
  'This page looks again by itself: the buttons work as soon as one is free.':
    'Diese Seite sieht von selbst wieder nach: Sobald ein Platz frei ist, können Sie sich anmelden.',
  'A demo server is free: choose who to be.': 'Ein Demo-Server ist frei: Wählen Sie, wer Sie sein möchten.',
  'Asking the demo who you may sign in as…': 'Die Demo wird gefragt, als wer Sie sich anmelden können…',
  'Asking your server for your forms…': 'Ihre Formulare werden bei Ihrem Server abgefragt…',
  People: 'Personen',
  'Sign in as {name}': 'Als {name} anmelden',
  'One cookie holds a random name for your server and nothing else. Whoever holds it can sign in to your server, so it goes only to this demo’s own addresses, no script can read it, and your browser keeps it no longer than its session. The token for the person you choose is held in this tab’s memory and sent only in the Authorization header; reloading the page signs you out, and your server keeps your changes until it stops.':
    'Ein einziges Cookie enthält einen zufälligen Namen für Ihren Server und sonst nichts. Wer es hat, kann sich an Ihrem Server anmelden. Deshalb geht es nur an die Adressen dieser Demo, kein Skript kann es lesen, und Ihr Browser behält es nicht länger als seine Sitzung. Das Token der gewählten Person bleibt im Speicher dieses Tabs und wird nur im Authorization-Header gesendet. Wenn Sie die Seite neu laden, sind Sie abgemeldet; Ihr Server behält Ihre Änderungen, bis er endet.',
  'Each internet connection can run {n} demo servers at once. To count them, the demo keeps a code made from your IP address and deletes it a little over an hour after your server starts at the latest. It never stores the address itself, but whoever runs the demo could work it out from the code until then.':
    'Über einen Internetanschluss können {n} Demo-Server gleichzeitig laufen. Um sie zu zählen, behält die Demo einen Code, der aus Ihrer IP-Adresse gebildet ist, und löscht ihn spätestens gut eine Stunde nach dem Start Ihres Servers. Die Adresse selbst speichert sie nie, aber wer die Demo betreibt, könnte sie bis dahin aus dem Code errechnen.',
  'Formancy Data is source-available: {repository} on GitHub.': 'Der Quelltext von Formancy Data ist einsehbar: {repository} auf GitHub.',
  'The demo could not be reached.': 'Die Demo ist nicht erreichbar.',
  'The demo did not answer in a way this page understands.': 'Diese Seite versteht die Antwort der Demo nicht.',

  // forms-nav.tsx, find-form.tsx, form-list.ts, linked-forms.tsx
  Forms: 'Formulare',
  'No forms you may read': 'Keine Formulare, die Sie lesen dürfen',
  'Choose a form': 'Formular wählen',
  'Show the forms': 'Formulare anzeigen',
  'Hide the forms': 'Formulare ausblenden',
  'Ask your administrator for access, then sign in again.': 'Bitten Sie Ihren Administrator um Zugriff und melden Sie sich dann noch einmal an.',
  'Sign out': 'Abmelden',
  'Find a form': 'Formular suchen',
  'Clear the search': 'Suche leeren',
  'No form’s title or id holds “{typed}”.': 'Kein Formular hat „{typed}“ im Titel oder in der Kennung.',
  '1 of {total} forms matches. Enter opens it.': '1 von {total} Formularen passt. Die Eingabetaste öffnet es.',
  '{matched} of {total} forms match.': '{matched} von {total} Formularen passen.',
  'Linked to {title}': 'Verknüpft mit {title}',
  'where {title}’s fields lead': 'worauf Felder von {title} verweisen',
  'rows that refer to {title}': 'Zeilen, die auf {title} verweisen',
  'where {title}’s fields lead, and rows that refer to {title}': 'worauf Felder von {title} verweisen, und Zeilen, die auf {title} verweisen',

  // density.ts, layout.ts, page.ts, display.tsx, form-head.tsx, page-choice.tsx, demo-tools.tsx
  Display: 'Darstellung',
  Density: 'Zeilenabstand',
  Comfortable: 'Weit',
  Compact: 'Mittel',
  Dense: 'Eng',
  Layout: 'Anordnung',
  'Side by side': 'Nebeneinander',
  Stacked: 'Untereinander',
  'Separate views': 'Einzeln',
  'Drill down': 'In Ebenen',
  'In a window this narrow, Side by side is drawn stacked.': 'In einem so schmalen Fenster steht „Nebeneinander“ untereinander.',
  'Page|of the two': 'Seite',
  Everyday: 'Alltag',
  Classic: 'Klassisch',
  'Everyday page': 'Zur Alltagsseite',
  'Classic page': 'Zur klassischen Seite',
  Operations: 'Was Sie hier dürfen',
  '{title} rows are added and removed with their {record}, in its own save; a change to one made here is saved by itself.':
    '{title}: Zeilen werden mit ihrem Datensatz in „{record}“ hinzugefügt und entfernt, beim Speichern dort. Eine Änderung an einer Zeile hier wird für sich gespeichert.',
  'For the demo': 'Für die Demo',
  Renderer: 'Renderer',

  // form-opening.tsx
  'Opening {title}…': '{title} wird geöffnet…',

  // unsaved-notice.tsx, leave.ts
  'Unsaved changes': 'Ungespeicherte Änderungen',
  'Keep editing': 'Weiter bearbeiten',
  'Discard and continue': 'Verwerfen und fortfahren',
  '{name}: {work}': '{name}: {work}',
  '{name}, {renderer}: {work}': '{name}, {renderer}: {work}',
  'changes that are not saved.': 'Änderungen, die nicht gespeichert sind.',
  'a save the server has not answered yet.': 'ein Speichern, das der Server noch nicht beantwortet hat.',
  'a save that may have been stored, not yet checked.': 'ein Speichern, das möglicherweise gelungen ist und noch nicht geprüft wurde.',
  'a deletion the server has not answered yet.': 'ein Löschen, das der Server noch nicht beantwortet hat.',
  'a deletion that may have been done, not yet checked.': 'ein Löschen, das möglicherweise gelungen ist und noch nicht geprüft wurde.',
  'an action the server has not answered yet.': 'eine Aktion, die der Server noch nicht beantwortet hat.',
  'an action that may have run, not yet checked.': 'eine Aktion, die möglicherweise ausgeführt wurde und noch nicht geprüft ist.',
  'a change the server has not answered yet.': 'eine Änderung, die der Server noch nicht beantwortet hat.',
  'a change that may have been made, not yet checked.': 'eine Änderung, die möglicherweise gelungen ist und noch nicht geprüft wurde.',
  'a page of lines the server has not answered yet.': 'eine Seite mit Zeilen, die der Server noch nicht beantwortet hat.',
  'lines that may have been created, not yet checked.': 'Zeilen, die möglicherweise angelegt wurden und noch nicht geprüft sind.',
  'Opening {record} closes these forms:': 'Wenn Sie Datensatz {record} öffnen, werden diese Formulare geschlossen:',
  'Opening {title} closes these forms:': 'Wenn Sie „{title}“ öffnen, werden diese Formulare geschlossen:',
  'Starting a new {title} closes these forms:': 'Wenn Sie einen neuen Eintrag in „{title}“ beginnen, werden diese Formulare geschlossen:',
  'Starting a new record closes these forms:': 'Wenn Sie einen neuen Datensatz beginnen, werden diese Formulare geschlossen:',
  'Deleting {record} closes these forms:': 'Wenn Sie Datensatz {record} löschen, werden diese Formulare geschlossen:',
  'Loading {record} closes these forms:': 'Wenn Sie Datensatz {record} laden, werden diese Formulare geschlossen:',
  'Copying {record} into a new record closes these forms:':
    'Wenn Sie Datensatz {record} in einen neuen Datensatz kopieren, werden diese Formulare geschlossen:',
  'Starting the next version of {record} closes these forms:':
    'Wenn Sie die nächste Version von Datensatz {record} beginnen, werden diese Formulare geschlossen:',
  'Opening {record}, just created in {renderer}, closes these forms:':
    'Wenn Datensatz {record}, eben in {renderer} angelegt, geöffnet wird, werden diese Formulare geschlossen:',
  "Reading {record} again in {renderer}, to keep its rows' changes, closes these forms:":
    'Wenn Datensatz {record} in {renderer} neu gelesen wird, um die Änderungen an den Zeilen zu behalten, werden diese Formulare geschlossen:',
  'Loading {record} as saved, with its rows, closes these forms:':
    'Wenn Sie Datensatz {record} mit seinen Zeilen so laden, wie er gespeichert ist, werden diese Formulare geschlossen:',
  'Reading {record} again, since {action} ran on it, closes these forms:':
    'Auf Datensatz {record} wurde „{action}“ ausgeführt. Wenn der Datensatz neu gelesen wird, werden diese Formulare geschlossen:',
  'Reading {record} again, since it was changed with the chosen records, closes these forms:':
    'Datensatz {record} wurde mit den ausgewählten Datensätzen geändert. Wenn der Datensatz neu gelesen wird, werden diese Formulare geschlossen:',
  'Closing the new record closes these forms:': 'Wenn Sie den neuen Datensatz schließen, werden auch diese Formulare geschlossen:',
  'Closing {record} closes these forms:': 'Wenn Sie Datensatz {record} schließen, werden auch diese Formulare geschlossen:',
  'Going back closes these forms:': 'Wenn Sie zurückgehen, werden diese Formulare geschlossen:',
  'Going forward closes these forms:': 'Wenn Sie vorwärtsgehen, werden diese Formulare geschlossen:',
  'Signing out closes these forms:': 'Wenn Sie sich abmelden, werden diese Formulare geschlossen:',
  'Changing the language closes these forms:': 'Wenn Sie die Sprache wechseln, werden diese Formulare geschlossen:',
  'Showing {renderer} closes these forms:': 'Wenn Sie {renderer} anzeigen, werden diese Formulare geschlossen:',
  'This closes these forms:': 'Dabei werden diese Formulare geschlossen:',
} as const
