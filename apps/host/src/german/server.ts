/*
 * What the page did not write and a person reads on it (0243), in German
 * under its English: the refusals of the server, of data-client, and of what
 * data-core reads in the browser. `tSentence` (say.ts) finds a sentence with
 * a gap by its text and any other by itself, and says one that is not here
 * in English.
 *
 * What there is to say is held by scripts/server-texts.test.mjs, which reads
 * it out of the sources that say it. A refusal calls a field by its key, so
 * the key stands in quotes; the typed filter calls it by its label. The
 * filter's own words -- and, or, is empty, yes -- are a notation (0131) and
 * stay as they are typed.
 */
export const SERVER = {
  // data-client: nothing answered, or not the data server
  'The data server could not be reached.': 'Der Server ist nicht erreichbar.',
  'The data server did not answer in a way this client understands.': 'Der Server hat eine Antwort geschickt, die diese Seite nicht versteht.',
  'The file did not arrive whole, so it was not kept. Try again.':
    'Die Datei ist unvollständig angekommen und wurde deshalb verworfen. Versuchen Sie es noch einmal.',
  'The answer to this save was lost between this page and the data server. It may have been saved.':
    'Die Antwort auf dieses Speichern ist auf dem Weg vom Server verloren gegangen. Es wurde möglicherweise gespeichert.',
  'The answer to this deletion was lost between this page and the data server. It may have been deleted.':
    'Die Antwort auf dieses Löschen ist auf dem Weg vom Server verloren gegangen. Der Datensatz wurde möglicherweise gelöscht.',
  'The answer to this action was lost between this page and the data server. It may have run.':
    'Die Antwort auf diese Aktion ist auf dem Weg vom Server verloren gegangen. Die Aktion wurde möglicherweise ausgeführt.',
  'The answer to this deletion of chosen records was lost between this page and the data server. Any of them may have been deleted.':
    'Die Antwort auf das Löschen der ausgewählten Datensätze ist auf dem Weg vom Server verloren gegangen. Jeder von ihnen wurde möglicherweise gelöscht.',
  'This record was not sent, so it was not deleted: the request stopped before it.':
    'Dieser Datensatz wurde nicht gesendet und deshalb nicht gelöscht: Die Anfrage endete vor ihm.',
  'The answer to this change of chosen records was lost between this page and the data server. Any of them may have been changed.':
    'Die Antwort auf die Änderung der ausgewählten Datensätze ist auf dem Weg vom Server verloren gegangen. Jeder von ihnen wurde möglicherweise geändert.',
  'This record was not sent, so it was not changed: the request stopped before it.':
    'Dieser Datensatz wurde nicht gesendet und deshalb nicht geändert: Die Anfrage endete vor ihm.',

  // data-client: a file, before any of it is sent
  'The file is larger than {max} MB, the most a file of records can be. Choose a smaller file.':
    'Die Datei ist größer als {max} MB. Mehr kann eine Datei mit Datensätzen nicht enthalten. Wählen Sie eine kleinere Datei.',
  'The file could not be read. Choose it again.': 'Die Datei konnte nicht gelesen werden. Wählen Sie sie noch einmal.',
  'The file is not UTF-8 text. Save it as CSV UTF-8 and choose it again.':
    'Die Datei ist nicht als UTF-8 gespeichert. Speichern Sie sie als „CSV UTF-8“ und wählen Sie sie noch einmal.',
  'The file has a header and no line under it, so there is nothing to create.': 'Unter der Kopfzeile der Datei steht keine Zeile. Es gibt nichts anzulegen.',
  'Line {line} is too large to send: a request to the data server carries at most {max} bytes.':
    'Zeile {line} ist zu groß zum Senden: Eine Anfrage an den Server fasst höchstens {max} Byte.',
  'The answer to this page of lines was lost between this page and the data server. Any of its lines may have been created.':
    'Die Antwort auf diese Zeilen ist auf dem Weg vom Server verloren gegangen. Jede von ihnen wurde möglicherweise angelegt.',
  'This line was not sent, so no record was created from it: the request stopped before it.':
    'Diese Zeile wurde nicht gesendet, und aus ihr wurde kein Datensatz angelegt: Die Anfrage endete vor ihr.',

  // data-core, records/csv-read.ts and csv.ts: a file as it is read and written
  'The file is empty: it has no header.': 'Die Datei ist leer: Sie hat keine Kopfzeile.',
  'Line {line} opens a quote that never closes.': 'In Zeile {line} beginnt ein Anführungszeichen, das nie geschlossen wird.',
  'Line {line} has a quote in the middle of a cell: a quoted cell ends at its closing quote, then a separator or the line’s end.':
    'In Zeile {line} steht ein Anführungszeichen mitten in einer Zelle. Nach dem schließenden Anführungszeichen muss ein Trennzeichen oder das Zeilenende folgen.',
  'Line {line} holds a carriage return outside quotes, which ends no line: quote the cell that holds it.':
    'Zeile {line} enthält außerhalb von Anführungszeichen ein Wagenrücklaufzeichen, das keine Zeile beendet. Setzen Sie die Zelle in Anführungszeichen.',
  'Line 1, the header, holds a carriage return outside quotes, which ends no line: quote the cell that holds it.':
    'Zeile 1, die Kopfzeile, enthält außerhalb von Anführungszeichen ein Wagenrücklaufzeichen, das keine Zeile beendet. Setzen Sie die Zelle in Anführungszeichen.',
  'Line {line} has 1 cell where the header has {headers}.': 'Zeile {line} hat 1 Zelle, die Kopfzeile hat {headers}.',
  'Line {line} has {cells} cells where the header has {headers}.': 'Zeile {line} hat {cells} Zellen, die Kopfzeile hat {headers}.',
  'Line {line}: {header} holds text a CSV file cannot carry: an unpaired surrogate or a NUL character.':
    'Zeile {line}: „{header}“ enthält Zeichen, die in einer CSV-Datei nicht stehen können: ein einzelnes UTF-16-Surrogat oder ein NUL-Zeichen.',
  'The header of column {place} holds text a CSV file cannot carry: an unpaired surrogate or a NUL character.':
    'Die Überschrift von Spalte {place} enthält Zeichen, die in einer CSV-Datei nicht stehen können: ein einzelnes UTF-16-Surrogat oder ein NUL-Zeichen.',
  '{header} holds text a CSV file cannot carry: an unpaired surrogate or a NUL character.':
    '„{header}“ enthält Zeichen, die in einer CSV-Datei nicht stehen können: ein einzelnes UTF-16-Surrogat oder ein NUL-Zeichen.',
  '{header} names a row whose key is too long for a token, so a file cannot say which.':
    '„{header}“ verweist auf eine Zeile, deren Schlüssel zu lang ist. In der Datei ließe sich nicht angeben, welche gemeint ist.',

  // data-core, records/filter-line.ts: what the typed filter and the filter panel cannot read
  'This quote is not closed.': 'Dieses Anführungszeichen wird nicht geschlossen.',
  'A condition comes before and.': 'Vor „and“ gehört eine Bedingung.',
  'A condition comes after and.': 'Nach „and“ gehört eine Bedingung.',
  'Join conditions with and.': 'Verbinden Sie Bedingungen mit „and“.',
  'Only values after = are joined by or: conditions are joined by and, and every one holds.':
    'Mit „or“ lassen sich nur Werte nach = verbinden. Bedingungen werden mit „and“ verbunden und müssen alle gelten.',
  '{field} equals one value: conditions are joined by and, and every one holds.':
    '{field} kann nur einem Wert gleich sein. Bedingungen werden mit „and“ verbunden und müssen alle gelten.',
  'or joins more values of {field}, as in {name} = a or b: conditions are joined by and.':
    '„or“ verbindet weitere Werte von {field}, zum Beispiel {name} = a or b. Bedingungen werden mit „and“ verbunden.',
  'No field is called {typed}: it is {name} in the line.': 'Kein Feld heißt {typed}. Schreiben Sie hier {name}.',
  'No field is called {typed}. Fields: {names}.': 'Kein Feld heißt {typed}. Felder: {names}.',
  '{field} offers {offer}, not {given}.': '{field} lässt sich nur mit {offer} filtern, nicht mit {given}.',
  '{field} offers {offers} and {last}, not {given}.': '{field} lässt sich mit {offers} und {last} filtern, nicht mit {given}.',
  'After {name} comes {offer}.': 'Nach {name} folgt {offer}.',
  'After {name} comes {offers} or {last}.': 'Nach {name} folgt {offers} oder {last}.',
  'After is comes empty or not empty.': 'Nach „is“ folgt „empty“ oder „not empty“.',
  'After is not comes empty.': 'Nach „is not“ folgt „empty“.',
  'After or comes another value of {field}.': 'Nach „or“ folgt ein weiterer Wert von {field}.',
  '{field} {operator} needs a value.': 'Nach {field} {operator} fehlt ein Wert.',
  '{field} {operator} needs text to find.': 'Nach {field} {operator} fehlt der gesuchte Text.',
  '{field} is yes or no.': 'Für {field} gibt es nur yes und no.',
  'Write numbers with a point and no separators: {number}.': 'Schreiben Sie Zahlen mit Punkt und ohne Trennzeichen, zum Beispiel {number}.',
  '{field} names {value} twice: keep one.': '{field} nennt {value} zweimal. Lassen Sie den Wert nur einmal stehen.',
  '{field} is named twice: keep one.': '{field} kommt zweimal vor. Lassen Sie nur eine Bedingung stehen.',
  '{field} has two lower bounds: keep one.': '{field} hat zwei untere Grenzen. Lassen Sie nur eine stehen.',
  '{field} has two upper bounds: keep one.': '{field} hat zwei obere Grenzen. Lassen Sie nur eine stehen.',
  "No record of {field} shown here is called {name}: pick one in its column's filter.":
    'Keiner der hier gezeigten Datensätze zu {field} heißt {name}. Wählen Sie ihn im Filter der Spalte aus.',
  "Two records of {field} shown here are called {name}: pick one in its column's filter.":
    'Zwei der hier gezeigten Datensätze zu {field} heißen {name}. Wählen Sie einen im Filter der Spalte aus.',

  // data-core, records/filter-complete.ts: what may come next in the typed filter
  is: 'ist',
  'is after': 'ist nach dem',
  'is over': 'ist größer als',
  'is on or after': 'ist frühestens am',
  'is at least': 'ist mindestens',
  'is before': 'ist vor dem',
  'is under': 'ist kleiner als',
  'is on or before': 'ist spätestens am',
  'is at most': 'ist höchstens',
  contains: 'enthält',
  'has no value': 'hat keinen Wert',
  'has a value': 'hat einen Wert',
  'and another condition that holds too': 'und eine weitere Bedingung, die auch gelten muss',
  'or another value of {field}': 'oder ein weiterer Wert von {field}',
  true: 'wahr',
  false: 'falsch',

  // data-core, lookup/ and records/: what a list, a search and a filter cannot ask
  'A search is at most {max} characters, and this one has {length}.': 'Eine Suche darf höchstens {max} Zeichen lang sein, diese hat {length}.',
  'A search cannot contain a control character.': 'Eine Suche darf keine Steuerzeichen enthalten.',
  'A search cannot contain an unpaired UTF-16 surrogate.': 'Die Suche enthält ein unvollständiges Unicode-Zeichen (ein einzelnes UTF-16-Surrogat).',
  '{source} has no searchable column, so it lists rows but cannot search them.': '„{source}“ lässt sich nur auflisten, nicht durchsuchen.',
  'What a contains condition on {field} finds is at most {max} characters, and this has {length}.':
    'Der gesuchte Text in „{field}“ darf höchstens {max} Zeichen lang sein, dieser hat {length}.',
  'What a contains condition on {field} finds cannot contain a control character.': 'Der gesuchte Text in „{field}“ darf keine Steuerzeichen enthalten.',
  'What a contains condition on {field} finds cannot contain an unpaired UTF-16 surrogate.':
    'Der gesuchte Text in „{field}“ enthält ein unvollständiges Unicode-Zeichen (ein einzelnes UTF-16-Surrogat).',
  'A value given for {field} is not one it can hold.': 'Einen der Werte im Filter auf „{field}“ kann das Feld nicht enthalten.',
  'A record given for {field} is not one it can refer to.': 'Auf einen der Datensätze im Filter auf „{field}“ kann das Feld nicht verweisen.',
  'A range on {field} has a from, a to or both.': 'Ein Bereich in „{field}“ braucht einen Anfang, ein Ende oder beides.',
  'A range on {field} cannot start after {day}, since the next midnight is past what SQL Server stores. From {day} on finds that day and anything later.':
    'Ein Bereich in „{field}“ kann nicht nach dem {day} beginnen, denn einen späteren Tag kann SQL Server nicht speichern. „Ab {day}“ findet diesen Tag und alles danach.',
  'An any-of condition on {field} has at least one value.': 'Für den Filter auf „{field}“ fehlt ein Wert.',
  'A filter names at most {max} values in its any-of conditions, and this one names {named}.':
    'Ein Filter kann höchstens {max} einzelne Werte nennen, dieser nennt {named}.',
  '{field} offers no {op} condition.': 'Für „{field}“ gibt es keine Bedingung „{op}“.',
  '{field} offers no empty condition: a row with no {lookup} shows it empty too, and no condition through {lookup} finds that row.':
    'Nach leeren Werten in „{field}“ lässt sich nicht filtern: Auch eine Zeile ohne „{lookup}“ zeigt das Feld leer, und über „{lookup}“ findet keine Bedingung diese Zeile.',
  '{field} is not a field you may filter this list by.': 'Nach „{field}“ können Sie diese Liste nicht filtern.',
  '{field} is not a field you may sort this list by.': 'Nach „{field}“ können Sie diese Liste nicht sortieren.',
  '{field} is not a field this list is filtered by.': 'Nach „{field}“ lässt sich diese Liste nicht filtern.',
  '{field} is not a field this list is sorted by.': 'Nach „{field}“ lässt sich diese Liste nicht sortieren.',
  'its filter is not as a request reads it: what a contains condition finds is stored trimmed.':
    'Der gesuchte Text im Filter beginnt oder endet mit einem Leerzeichen und kann so nicht gespeichert werden.',
  'This form has no field you may read that a search can match.': 'Dieses Formular hat kein Feld, das Sie lesen dürfen und das sich durchsuchen lässt.',
  'The record this page continues after has been deleted, or is no longer one you may read. Start again from the first page.':
    'Der Datensatz vor dieser Seite wurde gelöscht, oder Sie dürfen ihn nicht mehr lesen. Beginnen Sie wieder auf der ersten Seite.',
  "This form's key can be NULL, so its records have no order a page can rely on.":
    'Der Schlüssel dieses Formulars kann leer sein. Deshalb haben die Datensätze keine feste Reihenfolge und lassen sich nicht auflisten.',
  "Nothing scopes this form's records, though the options of {field} are filtered, so they are not listed.":
    'Die Datensätze dieses Formulars sind nicht eingeschränkt, die Optionen von „{field}“ aber schon. Deshalb werden sie nicht aufgelistet.',
  "Nothing scopes this form's records, though the options of {fields} and {last} are filtered, so they are not listed.":
    'Die Datensätze dieses Formulars sind nicht eingeschränkt, die Optionen von „{fields}“ und „{last}“ aber schon. Deshalb werden sie nicht aufgelistet.',
  "This form's records are named by fields you may not read, so they are not listed for you.":
    'Die Datensätze dieses Formulars werden durch Felder bezeichnet, die Sie nicht lesen dürfen. Deshalb werden sie Ihnen nicht aufgelistet.',

  // data-core, records/own-views.ts: a view of the person's own
  "A view's name must be text.": 'Der Name einer Ansicht muss ein Text sein.',
  "A view's name needs words a person can read.": 'Geben Sie der Ansicht einen Namen.',
  "A view's name cannot start or end with a space.": 'Der Name einer Ansicht darf nicht mit einem Leerzeichen beginnen oder enden.',
  "A view's name cannot contain a control character.": 'Der Name einer Ansicht darf keine Steuerzeichen enthalten.',
  "A view's name cannot contain an unpaired UTF-16 surrogate.":
    'Der Name der Ansicht enthält ein unvollständiges Unicode-Zeichen (ein einzelnes UTF-16-Surrogat).',
  "A view's name is at most {max} characters.": 'Der Name einer Ansicht darf höchstens {max} Zeichen lang sein.',
  'A view with no condition and no sort is every record: All records is that already.':
    'Eine Ansicht ohne Bedingung und ohne Sortierung zeigt alle Datensätze. Dafür gibt es schon „Alle“.',
  'It asks what the view “{view}” asks: pick that one.': 'Sie zeigt dasselbe wie die Ansicht „{view}“. Wählen Sie diese.',
  'It asks what your view “{view}” asks.': 'Sie zeigt dasselbe wie Ihre Ansicht „{view}“.',
  'You keep {max} views of this form: remove one first.': 'Sie haben schon {max} eigene Ansichten dieses Formulars. Löschen Sie zuerst eine.',
  'Your views of this form changed in another page while this one saved. Nothing was saved; try again.':
    'Ihre Ansichten dieses Formulars wurden währenddessen auf einer anderen Seite geändert. Es wurde nichts gespeichert. Versuchen Sie es noch einmal.',

  // data-core, codecs/: what a field cannot hold
  'A value is required.': 'Ein Wert ist erforderlich.',
  'Enter a number such as 1234.56, without spaces, signs other than a leading minus, or exponents.':
    'Geben Sie eine Zahl wie 1234.56 ein: mit Punkt, ohne Leerzeichen und Exponent, und ohne Vorzeichen außer einem Minus.',
  'At most {digits} digits after the decimal point.': 'Nach dem Dezimalpunkt ist Platz für höchstens {digits} Ziffern.',
  'At most {digits} digits before the decimal point.': 'Vor dem Dezimalpunkt ist Platz für höchstens {digits} Ziffern.',
  'Enter a whole number.': 'Geben Sie eine ganze Zahl ein.',
  'Expected a whole number.': 'Geben Sie eine ganze Zahl ein.',
  'Enter a whole number, without spaces, a plus sign, leading zeros or a decimal point.':
    'Geben Sie eine ganze Zahl ein, ohne Leerzeichen, Pluszeichen, führende Nullen und Dezimalpunkt.',
  'Enter a whole number from {min} to {max}.': 'Geben Sie eine ganze Zahl von {min} bis {max} ein.',
  'Expected a finite number.': 'Geben Sie eine Zahl ein, zum Beispiel 1234.56.',
  'Too large for a 32-bit floating-point number, which holds up to about 3.4e38.': 'Diese Zahl ist zu groß: Das Feld fasst Zahlen bis etwa 3.4e38.',
  'Too close to zero for a 32-bit floating-point number, which would store it as 0.': 'Diese Zahl liegt zu nahe bei null: Sie würde als 0 gespeichert.',
  'At most {n} characters.': 'Es sind höchstens {n} Zeichen möglich.',
  'At most {n} characters, counting an emoji as two.': 'Es sind höchstens {n} Zeichen möglich; ein Emoji zählt als zwei.',
  'At most {n} bytes of UTF-8: a letter such as é takes two, and an emoji four.':
    'Es sind höchstens {n} Byte in UTF-8 möglich: Ein Buchstabe wie é braucht zwei, ein Emoji vier.',
  'Text cannot contain a NUL character.': 'Der Text darf kein NUL-Zeichen enthalten.',
  'Text cannot contain an unpaired UTF-16 surrogate, which UTF-8 cannot carry.':
    'Der Text enthält ein unvollständiges Unicode-Zeichen (ein einzelnes UTF-16-Surrogat), das sich nicht speichern lässt.',
  'Expected true or false.': 'Möglich sind nur true und false.',
  'Expected yes, no or no answer.': 'Möglich sind nur Ja, Nein oder keine Angabe.',
  'Expected a real date as YYYY-MM-DD.': 'Geben Sie ein gültiges Datum in der Form JJJJ-MM-TT ein.',
  'Expected a time of day as HH:MM.': 'Geben Sie eine Uhrzeit in der Form HH:MM ein.',
  'Expected an instant as YYYY-MM-DDTHH:MM:SSZ, in UTC.': 'Geben Sie einen Zeitpunkt in UTC ein, zum Beispiel 2026-12-29T14:30:00Z.',
  'Expected a UUID.': 'Geben Sie eine UUID ein.',
  'Expected one of the options this field offers.': 'Wählen Sie eine der Optionen dieses Felds.',

  // data-core, codecs/codec.ts and records/lines.ts: why a file's column is not written
  'The database writes this column ({generated}).': 'Diese Spalte füllt die Datenbank selbst ({generated}).',
  '{type} has no tested codec.': 'Werte vom Typ {type} lassen sich hier nicht speichern.',
  'No tested codec exists for this type.': 'Werte dieses Typs lassen sich hier nicht speichern.',
  '{name} has no labels, so nothing but NULL can be written.': 'Für {name} ist kein Wert festgelegt, der sich speichern ließe.',
  '{name} has an empty label, which a select cannot tell from no answer.':
    'Zu {name} gehört ein leerer Wert, der sich in einer Auswahl nicht von keiner Angabe unterscheiden lässt.',
  'A timestamp without a time zone has no formancy field: formancy datetime is an instant, and converting would guess a zone.':
    'Für einen Zeitpunkt ohne Zeitzone gibt es in Formularen kein Feld: Beim Umrechnen müsste die Zeitzone geraten werden.',
  'A rowversion is a concurrency token the database writes.': 'Diese Versionskennung (rowversion) vergibt die Datenbank.',
  'This connection’s account may not insert it.': 'Das Konto dieser Datenbankverbindung darf die Spalte nicht füllen.',
  'The database fills this key by its default.': 'Diesen Schlüssel vergibt die Datenbank.',
  'This form never writes it on create.': 'Dieses Formular speichert die Spalte beim Anlegen nie.',
  'The server stamps it: who wrote a record, and when, never comes from a file.':
    'Diese Spalte füllt der Server: Wer einen Datensatz wann gespeichert hat, wird nie aus einer Datei übernommen.',
  'Its value comes from the trusted context, never from a file.': 'Der Wert ergibt sich aus Ihrer Anmeldung und wird nie aus einer Datei übernommen.',
  'You may not write it.': 'Sie dürfen dieses Feld nicht ausfüllen.',
  'No field of this form is headed so.': 'Kein Feld dieses Formulars hat diese Überschrift.',
  'The map gives this column no field.': 'Dieser Spalte ist kein Feld zugeordnet.',
  'The “{column}” column is the one this lookup is read from: a label is for recognising a row.':
    'Dieses Auswahlfeld wird aus der Spalte „{column}“ gelesen. Die Bezeichnung dient nur dazu, eine Zeile zu erkennen.',

  // data-core, records/lines.ts and lines-labels.ts: a file's columns and labels
  'The file’s columns cannot be given to this form’s fields.': 'Die Spalten der Datei lassen sich den Feldern dieses Formulars nicht zuordnen.',
  '“{header}” is the heading of two fields, {fields} and {last}: head its column by the key of the one it fills.':
    '„{header}“ ist die Überschrift von zwei Feldern, „{fields}“ und „{last}“. Setzen Sie als Spaltenüberschrift den Schlüssel des Felds ein, das die Spalte füllt.',
  '“{header}” is the heading of {count} fields, {fields} and {last}: head its column by the key of the one it fills.':
    '„{header}“ ist die Überschrift von {count} Feldern: {fields} und {last}. Setzen Sie als Spaltenüberschrift den Schlüssel des Felds ein, das die Spalte füllt.',
  '{heading} ({field}): every record this form creates needs it, and no column of the file writes it.':
    '{heading} ({field}): Jeder neue Datensatz dieses Formulars braucht einen Wert, aber keine Spalte der Datei füllt das Feld.',
  'The map gives {given} columns where the file has {columns}.': 'Zugeordnet sind {given} Spalten, die Datei hat {columns}.',
  'Column {place}, “{header}”, is given neither a field nor null.':
    'Der Spalte {place}, „{header}“, ist kein Feld zugeordnet und auch nicht „Nicht übernehmen“.',
  'Column {place}, “{header}”, is given {field}, which is not a field of this form.':
    'Der Spalte {place}, „{header}“, ist „{field}“ zugeordnet. Das ist kein Feld dieses Formulars.',
  'Column {place}, “{header}”, is given {field} as neither a value, a key nor a label.':
    'Der Spalte {place}, „{header}“, ist „{field}“ zugeordnet, aber weder als Wert noch als Schlüssel oder Bezeichnung.',
  'Column {place}, “{header}”, is given {field} as a value: {field} is a lookup, whose column holds its key or its label.':
    'Der Spalte {place}, „{header}“, ist „{field}“ als Wert zugeordnet. „{field}“ ist ein Auswahlfeld: Seine Spalte enthält den Schlüssel oder die Bezeichnung.',
  'Column {place}, “{header}”, is given {field} as a key: {field} is not a lookup, and its column holds its value.':
    'Der Spalte {place}, „{header}“, ist „{field}“ als Schlüssel zugeordnet. „{field}“ ist kein Auswahlfeld: Seine Spalte enthält den Wert.',
  'Column {place}, “{header}”, is given {field} as a label: {field} is not a lookup, and its column holds its value.':
    'Der Spalte {place}, „{header}“, ist „{field}“ als Bezeichnung zugeordnet. „{field}“ ist kein Auswahlfeld: Seine Spalte enthält den Wert.',
  '{field} is given two columns, “{first}” and “{second}”.': '„{field}“ ist zwei Spalten zugeordnet, „{first}“ und „{second}“.',
  'the key of {field} is given two columns, “{first}” and “{second}”.': 'Der Schlüssel von „{field}“ ist zwei Spalten zugeordnet, „{first}“ und „{second}“.',
  'the label of {field} is given two columns, “{first}” and “{second}”.':
    'Die Bezeichnung von „{field}“ ist zwei Spalten zugeordnet, „{first}“ und „{second}“.',
  'More than one option is labelled so: a “{column}” column says which one is meant.':
    'Mehrere Optionen haben diese Bezeichnung. Eine Spalte „{column}“ gibt an, welche gemeint ist.',
  'Too many options are labelled much like this to tell which one bears it: a “{column}” column says which one is meant.':
    'Zu viele Optionen heißen so ähnlich, um die richtige zu finden. Eine Spalte „{column}“ gibt an, welche gemeint ist.',

  // data-core, policy/evaluate.ts: what a person may not do
  'no role of this actor may read with this form': 'Mit Ihren Rollen dürfen Sie in diesem Formular keine Datensätze lesen.',
  'no role of this actor may create with this form': 'Mit Ihren Rollen dürfen Sie in diesem Formular keine Datensätze anlegen.',
  'no role of this actor may update with this form': 'Mit Ihren Rollen dürfen Sie in diesem Formular keine Datensätze ändern.',
  'no role of this actor may delete with this form': 'Mit Ihren Rollen dürfen Sie in diesem Formular keine Datensätze löschen.',
  'no role of this actor may run {action} with this form': 'Mit Ihren Rollen dürfen Sie die Aktion „{action}“ in diesem Formular nicht ausführen.',
  'no role of this actor may delete chosen records together with this form':
    'Mit Ihren Rollen dürfen Sie in diesem Formular nicht mehrere ausgewählte Datensätze auf einmal löschen.',
  'no role of this actor may change chosen records together with this form':
    'Mit Ihren Rollen dürfen Sie in diesem Formular nicht mehrere ausgewählte Datensätze auf einmal ändern.',
  'no role of this actor may create records from a file with this form':
    'Mit Ihren Rollen dürfen Sie in diesem Formular keine Datensätze aus einer Datei anlegen.',
  '{field} is not a field of this form': '„{field}“ ist kein Feld dieses Formulars.',
  '{field} is not writable for this actor': 'Sie dürfen das Feld „{field}“ nicht ändern.',
  '{field} is never written by this form on create': 'Das Feld „{field}“ wird in diesem Formular beim Anlegen nie gespeichert.',
  '{field} is never written by this form on update': 'Das Feld „{field}“ wird in diesem Formular beim Ändern nie gespeichert.',
  '{field} is stamped by the server: who wrote the record, and when, never comes from the request':
    'Das Feld „{field}“ füllt der Server: Wer einen Datensatz wann gespeichert hat, lässt sich nicht eingeben.',
  '{field} is pinned by a row filter: its value comes from the trusted context, never from the request':
    'Der Wert von „{field}“ ergibt sich aus Ihrer Anmeldung und lässt sich nicht eingeben.',
  'the policy says nothing about which rows {field} may offer, so it offers none':
    'Für „{field}“ ist nicht festgelegt, welche Zeilen zur Auswahl stehen. Deshalb werden keine angeboten.',
  'this actor may neither read nor write {field}, so its options are not theirs to search':
    'Sie dürfen das Feld „{field}“ weder lesen noch ändern und deshalb auch seine Optionen nicht durchsuchen.',
  '{field} may not start where this create puts it, for your roles.':
    'Mit Ihren Rollen darf ein neuer Datensatz nicht mit diesem Wert im Feld „{field}“ beginnen.',
  '{field} may not move from where it is to where this update puts it, for your roles.':
    'Mit Ihren Rollen darf das Feld „{field}“ nicht vom jetzigen auf den gewählten Wert wechseln.',
  '{field} may not move from where it is to no value: every move ends at one.':
    'Das Feld „{field}“ lässt sich nicht leeren: Jeder Wechsel endet bei einem Wert.',
  '{field} moves only from where the record is, and this record could not be read to say.':
    'Das Feld „{field}“ kann nur vom jetzigen Wert aus wechseln, und dieser Datensatz konnte dafür nicht gelesen werden.',

  // data-core, records/plan.ts and the planners beside it: what a form does not offer, and what a write cannot be
  '{fields} cannot be written': 'Diese Eingaben lassen sich so nicht speichern: {fields}.',
  'This form does not offer create.': 'In diesem Formular lassen sich keine Datensätze anlegen.',
  'This form does not offer update.': 'In diesem Formular lassen sich keine Datensätze ändern.',
  'This form does not offer delete.': 'In diesem Formular lassen sich keine Datensätze löschen.',
  'This form does not offer supersede.': 'Dieses Formular bietet keine Änderung ab einem Datum an.',
  'This form does not offer create in a save of {field}.': 'Zusammen mit „{field}“ lassen sich in diesem Formular keine Zeilen anlegen.',
  'This form does not offer update in a save of {field}.': 'Zusammen mit „{field}“ lassen sich in diesem Formular keine Zeilen ändern.',
  'This form does not offer delete in a save of {field}.': 'Zusammen mit „{field}“ lassen sich in diesem Formular keine Zeilen löschen.',
  'This form does not offer supersede in a save of {field}.': 'Zusammen mit „{field}“ bietet dieses Formular keine Änderung ab einem Datum an.',
  'This form does not offer a change from a date.': 'Dieses Formular bietet keine Änderung ab einem Datum an.',
  'This form offers no action {action}.': 'Dieses Formular bietet keine Aktion „{action}“ an.',
  'This form offers no such action.': 'Dieses Formular bietet diese Aktion nicht an.',
  "{fields} is no field of {action}'s dialog": '„{fields}“ ist kein Feld im Dialog der Aktion „{action}“.',
  "{fields} are no field of {action}'s dialog": 'Diese Felder gehören nicht zum Dialog der Aktion „{action}“: {fields}.',
  "This form's rows are created and deleted with the record they belong to, in one save.":
    'Die Zeilen dieses Formulars werden zusammen mit dem Datensatz angelegt und gelöscht, zu dem sie gehören.',
  'A record of this form is created with the rows saved with it, in one save.':
    'Ein Datensatz dieses Formulars wird zusammen mit seinen Zeilen angelegt, in einem Schritt.',
  "This form's rows are not saved with a record.": 'Die Zeilen dieses Formulars werden nicht zusammen mit einem Datensatz gespeichert.',
  "This form's rows are saved with another record, so it saves none of its own with it.":
    'Die Zeilen dieses Formulars werden mit einem anderen Datensatz gespeichert. Eigene Zeilen lassen sich deshalb nicht mitspeichern.',
  'A form over versions saves no rows with its records.': 'Ein Formular mit Versionen speichert keine Zeilen zusammen mit seinen Datensätzen.',
  '{field} names the record this row is saved with, which the save supplies and the request never does':
    '„{field}“ nennt den Datensatz, mit dem diese Zeile gespeichert wird. Das Feld wird beim Speichern gefüllt und lässt sich nicht eingeben.',
  '{field} names the record this row is saved with, and a save never moves a row to another':
    '„{field}“ nennt den Datensatz, mit dem diese Zeile gespeichert wird. Beim Speichern lässt sich eine Zeile keinem anderen Datensatz zuordnen.',
  "A record's key is not changed by an update.": 'Der Schlüssel eines Datensatzes lässt sich nicht ändern.',
  'These answers change no column.': 'Es wurde nichts geändert.',
  'The save changes nothing: no answer of the record and no row.': 'Es gibt nichts zu speichern: Weder am Datensatz noch an einer Zeile wurde etwas geändert.',
  'These answers change no field: a change of chosen records names at least one.':
    'Es ist kein Feld angegeben: Für die ausgewählten Datensätze muss sich mindestens eines ändern.',
  '{fields} is not changed in chosen records together with this form':
    'Das Feld „{fields}“ lässt sich in diesem Formular nicht für mehrere ausgewählte Datensätze auf einmal ändern.',
  '{fields} are not changed in chosen records together with this form':
    'Diese Felder lassen sich in diesem Formular nicht für mehrere ausgewählte Datensätze auf einmal ändern: {fields}.',
  'The request names one record twice. Nothing was done.': 'Ein Datensatz kommt doppelt vor. Es wurde nichts geändert.',
  'Update needs a confirmed concurrency token, and this form has none: a stale save could not be detected.':
    'In diesem Formular lässt sich nichts ändern: Ohne Version ist nicht zu erkennen, ob ein Datensatz inzwischen geändert wurde.',
  'This form identifies no record: the table has no primary or unique key.':
    'In diesem Formular lässt sich kein einzelner Datensatz öffnen: Die Tabelle hat keinen eindeutigen Schlüssel.',
  'This form cannot address a record: a key column has no settled spelling for a token.':
    'In diesem Formular lässt sich kein einzelner Datensatz öffnen: Der Typ einer Schlüsselspalte eignet sich nicht dafür.',
  'A save of these rows alone must move the record’s rowversion, and this form confirms no column to touch.':
    'Diese Zeilen lassen sich nicht ohne eine Änderung am Datensatz speichern: Es ist nicht festgelegt, wie der Datensatz dabei seine neue Version erhält.',
  "This record's {column} is filled by the database in a way that can repeat, so its rows cannot be saved with it until it is given.":
    '„{column}“ füllt die Datenbank so, dass sich ein Wert wiederholen kann. Geben Sie einen Wert ein, damit sich die Zeilen zusammen mit dem Datensatz speichern lassen.',

  // data-core, records/save.ts, and save-answers.ts of the server: how many rows a record has
  '{form} holds at most {max} row of this record; it would hold {held}.': '„{form}“ kann höchstens {max} Zeile dieses Datensatzes enthalten. Es wären {held}.',
  '{form} holds at most {max} rows of this record; it would hold {held}.':
    '„{form}“ kann höchstens {max} Zeilen dieses Datensatzes enthalten. Es wären {held}.',
  '{form} holds at least {min} row of this record; it would hold {held}.':
    '„{form}“ muss mindestens {min} Zeile dieses Datensatzes enthalten. Es wären {held}.',
  '{form} holds at least {min} rows of this record; it would hold {held}.':
    '„{form}“ muss mindestens {min} Zeilen dieses Datensatzes enthalten. Es wären {held}.',
  '{form} holds at most {bound} row of this record; this save would leave it {held}.':
    '„{form}“ kann höchstens {bound} Zeile dieses Datensatzes enthalten. Nach diesem Speichern wären es {held}.',
  '{form} holds at most {bound} rows of this record; this save would leave it {held}.':
    '„{form}“ kann höchstens {bound} Zeilen dieses Datensatzes enthalten. Nach diesem Speichern wären es {held}.',
  '{form} holds at least {bound} row of this record; this save would leave it {held}.':
    '„{form}“ muss mindestens {bound} Zeile dieses Datensatzes enthalten. Nach diesem Speichern wären es {held}.',
  '{form} holds at least {bound} rows of this record; this save would leave it {held}.':
    '„{form}“ muss mindestens {bound} Zeilen dieses Datensatzes enthalten. Nach diesem Speichern wären es {held}.',
  '{form} holds no such row of this record.': 'Diese Zeile gibt es unter „{form}“ in diesem Datensatz nicht.',
  'No such row of this record.': 'Diese Zeile gibt es in diesem Datensatz nicht.',
  'The record is not one these rows may reference.': 'Auf diesen Datensatz dürfen diese Zeilen nicht verweisen.',

  // data-core, records/supersede.ts: a change from a date
  'This version has ended; only the open version of a chain changes from a date.':
    'Diese Version ist beendet. Ab einem Datum ändern lässt sich nur die offene Version.',
  'The next version must start after the open one starts.': 'Die nächste Version muss nach dem Beginn der offenen Version beginnen.',
  'A change from a date needs {from} and {to} read, and this actor may not read both.':
    'Für eine Änderung ab einem Datum müssen Sie „{from}“ und „{to}“ lesen dürfen.',
  "{field} is the server's in a change from a date: the next version's end is open.":
    'Das Feld „{field}“ füllt bei einer Änderung ab einem Datum der Server: Das Ende der nächsten Version ist offen.',
  "{field} is the server's in a change from a date: the next version's chain is the one it follows.":
    'Das Feld „{field}“ füllt bei einer Änderung ab einem Datum der Server: Die nächste Version gehört zu derselben Reihe wie die bisherige.',

  // data-core, records/drift.ts and actions/plan.ts: the database is not as it was published
  'The database changed since this form was published, and the form can no longer show its records faithfully. An administrator must review it.':
    'Die Datenbank wurde seit der Veröffentlichung dieses Formulars geändert, und das Formular kann seine Datensätze nicht mehr richtig anzeigen. Ein Administrator muss es prüfen.',
  'The database changed since this form was published, in a way this form cannot save safely. Nothing was saved; an administrator must review the form.':
    'Die Datenbank wurde seit der Veröffentlichung dieses Formulars so geändert, dass es nicht mehr sicher speichern kann. Es wurde nichts gespeichert. Ein Administrator muss das Formular prüfen.',
  'The database changed since this form was published, in a way this form cannot delete safely. Nothing was deleted; an administrator must review the form.':
    'Die Datenbank wurde seit der Veröffentlichung dieses Formulars so geändert, dass es nicht mehr sicher löschen kann. Es wurde nichts gelöscht. Ein Administrator muss das Formular prüfen.',
  'The database changed since this form was published, and nothing this form offers you can be done safely until an administrator reviews it.':
    'Die Datenbank wurde seit der Veröffentlichung dieses Formulars geändert. Was es Ihnen anbietet, lässt sich erst wieder sicher ausführen, wenn ein Administrator es geprüft hat.',
  'The database changed since this form was published, and its records no longer have an order a page can rely on. An administrator must review it.':
    'Die Datenbank wurde seit der Veröffentlichung dieses Formulars geändert, und seine Datensätze haben keine feste Reihenfolge mehr. Ein Administrator muss es prüfen.',
  'The database changed since this form was published, in a way this action cannot run safely. Nothing was done; an administrator must review the form.':
    'Die Datenbank wurde seit der Veröffentlichung dieses Formulars so geändert, dass sich diese Aktion nicht mehr sicher ausführen lässt. Es wurde nichts geändert. Ein Administrator muss das Formular prüfen.',
  'The database changed since this form was published.': 'Die Datenbank wurde seit der Veröffentlichung dieses Formulars geändert.',
  'The database changed since this form was published. Nothing was done.':
    'Die Datenbank wurde seit der Veröffentlichung dieses Formulars geändert. Es wurde nichts geändert.',

  // the server: signing in, and the forms
  'A valid host token is required.': 'Ein gültiges Token des Hosts ist erforderlich.',
  'Rate limit exceeded, retry in {n} second': 'Zu viele Anfragen in kurzer Zeit. Versuchen Sie es in {n} Sekunde noch einmal.',
  'Rate limit exceeded, retry in {n} seconds': 'Zu viele Anfragen in kurzer Zeit. Versuchen Sie es in {n} Sekunden noch einmal.',
  'Rate limit exceeded, retry in {n} minute': 'Zu viele Anfragen in kurzer Zeit. Versuchen Sie es in {n} Minute noch einmal.',
  'Rate limit exceeded, retry in {n} minutes': 'Zu viele Anfragen in kurzer Zeit. Versuchen Sie es in {n} Minuten noch einmal.',
  'Request body is too large': 'Das ist zu viel für eine Anfrage an den Server. Kürzen Sie die Eingaben und versuchen Sie es noch einmal.',
  "This could not be completed; the operator's log says why.": 'Das konnte nicht abgeschlossen werden. Den Grund nennt das Protokoll des Servers.',
  'The forms cannot be listed now.': 'Die Formulare können gerade nicht aufgelistet werden.',
  'No form is called {id}.': 'Es gibt kein Formular „{id}“.',
  'This form is not available to you.': 'Dieses Formular steht Ihnen nicht zur Verfügung.',
  'Version {version} of {id} no longer validates and is not served.': 'Version {version} von „{id}“ ist nicht mehr gültig und wird nicht angezeigt.',
  'This form is published with a configuration the server cannot apply.':
    'Dieses Formular ist mit Einstellungen veröffentlicht, die der Server nicht anwenden kann.',
  'This form is published against a connection this server does not have.':
    'Dieses Formular ist für eine Datenbankverbindung veröffentlicht, die dieser Server nicht hat.',
  'The database cannot be reached. Nothing was saved.': 'Die Datenbank ist nicht erreichbar. Es wurde nichts gespeichert.',

  // the server, runtime-errors.ts: what the database answered a save or a deletion
  'No such record.': 'Diesen Datensatz gibt es nicht.',
  'The record changed since it was read. Reload it, review the changes, and save again.':
    'Der Datensatz wurde inzwischen geändert. Laden Sie ihn neu, prüfen Sie die Änderungen und speichern Sie noch einmal.',
  'The record changed since it was read. Reload it and review the changes before deleting it.':
    'Der Datensatz wurde inzwischen geändert. Laden Sie ihn neu und prüfen Sie die Änderungen, bevor Sie ihn löschen.',
  'This record or its rows changed since they were read. Reload them, review the changes, and save again.':
    'Der Datensatz oder seine Zeilen wurden inzwischen geändert. Laden Sie alles neu, prüfen Sie die Änderungen und speichern Sie noch einmal.',
  'This version has ended, and only the open version is changed. Nothing was saved.':
    'Diese Version ist beendet, und nur die offene Version lässt sich ändern. Es wurde nichts gespeichert.',
  'This already has versions: change its open version from a date instead. Nothing was saved.':
    'Hierzu gibt es schon Versionen. Ändern Sie stattdessen die offene Version ab einem Datum. Es wurde nichts gespeichert.',
  'This update could not be compared with the record as read. Nothing was saved.':
    'Diese Änderung ließ sich nicht mit dem gelesenen Datensatz vergleichen. Es wurde nichts gespeichert.',
  'Another record already has this value.': 'Ein anderer Datensatz hat diesen Wert schon.',
  'This refers to a record that does not exist, or is still referred to.':
    'Der Datensatz, auf den hier verwiesen wird, ist nicht vorhanden, oder andere Datensätze verweisen noch auf diesen.',
  'The database does not accept this value.': 'Die Datenbank nimmt diesen Wert nicht an.',
  'This value is longer than the database stores.': 'Dieser Wert ist länger, als die Datenbank speichern kann.',
  'This value is outside the range the database stores.': 'Dieser Wert liegt außerhalb des Bereichs, den die Datenbank speichern kann.',
  'The database connection is not allowed to do this.': 'Die Datenbankverbindung ist dafür nicht berechtigt.',
  'The database refused this request, and nothing was saved. Sending it again will be refused the same way.':
    'Die Datenbank hat diese Anfrage abgelehnt, und es wurde nichts gespeichert. Noch einmal gesendet, wird sie genauso abgelehnt.',
  'The database refused this request, and nothing was deleted. Sending it again will be refused the same way.':
    'Die Datenbank hat diese Anfrage abgelehnt, und es wurde nichts gelöscht. Noch einmal gesendet, wird sie genauso abgelehnt.',
  'The database could not complete this now. Nothing was saved.': 'Die Datenbank konnte das gerade nicht ausführen. Es wurde nichts gespeichert.',
  'The database could not complete this now. Nothing was deleted.': 'Die Datenbank konnte das gerade nicht ausführen. Es wurde nichts gelöscht.',
  'The database could not complete this save now, or not within the {ms} ms the server allows, and it was rolled back. Nothing was saved.':
    'Die Datenbank konnte dieses Speichern gerade nicht abschließen oder nicht innerhalb der {ms} ms, die der Server zulässt. Es wurde nichts gespeichert.',
  'Other records still refer to this one, so the database keeps it. Nothing was deleted.':
    'Andere Datensätze verweisen noch auf diesen, deshalb behält ihn die Datenbank. Es wurde nichts gelöscht.',

  // the server, runtime-errors.ts: a write whose answer the database lost
  'The connection to the database failed after the save was sent. It may have been saved. Load the record and its rows to see what they hold. Saving again with the same version is safe: it is stored at most once.':
    'Die Verbindung zur Datenbank brach ab, nachdem das Speichern gesendet war. Es wurde möglicherweise gespeichert. Laden Sie den Datensatz und seine Zeilen, um zu sehen, was gespeichert ist. Mit derselben Version können Sie unbesorgt noch einmal speichern: Gespeichert wird höchstens einmal.',
  'The connection to the database failed after the record and its rows were sent. They may have been saved, and the database numbers new records, so only a search of your own can tell.':
    'Die Verbindung zur Datenbank brach ab, nachdem der Datensatz und seine Zeilen gesendet waren. Sie wurden möglicherweise gespeichert. Die Nummern neuer Datensätze vergibt die Datenbank, deshalb lässt sich das nur mit einer Suche feststellen.',
  'The connection to the database failed after the record and its rows were sent. They may have been saved: read the record before entering it again.':
    'Die Verbindung zur Datenbank brach ab, nachdem der Datensatz und seine Zeilen gesendet waren. Sie wurden möglicherweise gespeichert. Sehen Sie nach dem Datensatz, bevor Sie ihn noch einmal erfassen.',
  'The connection to the database failed after the change from a date was sent. It may have been saved. Sending it again with the same version is safe: it is stored at most once, and if it was, that is answered as changed since it was read.':
    'Die Verbindung zur Datenbank brach ab, nachdem die Änderung ab einem Datum gesendet war. Sie wurde möglicherweise gespeichert. Mit derselben Version können Sie sie unbesorgt noch einmal senden: Gespeichert wird höchstens einmal, und war sie schon gespeichert, heißt es dann, dass der Datensatz inzwischen geändert wurde.',
  'The connection to the database failed after the deletion was sent. It may have been deleted. Deleting again with the same version deletes nothing else: if it was deleted, that is answered as not found.':
    'Die Verbindung zur Datenbank brach ab, nachdem das Löschen gesendet war. Der Datensatz wurde möglicherweise gelöscht. Noch einmal mit derselben Version zu löschen, löscht nichts anderes: War er schon gelöscht, wird er dann nicht mehr gefunden.',
  'The connection to the database failed after the change was sent. It may have been saved. Saving again with the same version is safe: it is stored at most once.':
    'Die Verbindung zur Datenbank brach ab, nachdem die Änderung gesendet war. Sie wurde möglicherweise gespeichert. Mit derselben Version können Sie unbesorgt noch einmal speichern: Gespeichert wird höchstens einmal.',
  'The connection to the database failed after the record was sent. It may have been saved: read it before entering it again.':
    'Die Verbindung zur Datenbank brach ab, nachdem der Datensatz gesendet war. Er wurde möglicherweise gespeichert. Sehen Sie nach ihm, bevor Sie ihn noch einmal erfassen.',
  'The connection to the database failed after the record was sent. It may have been saved, and the database numbers new records, so only a search of your own can tell.':
    'Die Verbindung zur Datenbank brach ab, nachdem der Datensatz gesendet war. Er wurde möglicherweise gespeichert. Die Nummern neuer Datensätze vergibt die Datenbank, deshalb lässt sich das nur mit einer Suche feststellen.',

  // the server: selections, options and rows it has to look up first
  'This is not one of the options this form offers.': 'Das ist keine der Optionen, die dieses Formular anbietet.',
  'A selection is not one of the options.': 'Eine Auswahl gehört nicht zu den angebotenen Optionen.',
  'A selection could not be checked. Nothing was saved.': 'Eine Auswahl konnte nicht geprüft werden. Es wurde nichts gespeichert.',
  'A label could not be looked up. Nothing was saved.': 'Eine Bezeichnung konnte nicht nachgeschlagen werden. Es wurde nichts gespeichert.',
  'The forms this one is saved with cannot be read now. Nothing was saved.':
    'Die Formulare, die zusammen mit diesem gespeichert werden, können gerade nicht gelesen werden. Es wurde nichts gespeichert.',
  'This form has no lookup called {source}.': 'Dieses Formular hat kein Auswahlfeld „{source}“.',
  'The options could not be loaded.': 'Die Optionen konnten nicht geladen werden.',
  'The selected options could not be loaded.': 'Die gewählten Optionen konnten nicht geladen werden.',
  'The search took longer than this server allows ({ms} ms), and the database was told to stop it. The same search will take as long again.':
    'Die Suche hat länger gedauert, als dieser Server zulässt ({ms} ms), und wurde abgebrochen. Dieselbe Suche dauert wieder so lange.',
  'The count took longer than this server allows ({ms} ms), and the database was told to stop it. The same count will take as long again.':
    'Das Zählen hat länger gedauert, als dieser Server zulässt ({ms} ms), und wurde abgebrochen. Noch einmal zu zählen, dauert wieder so lange.',

  // the server, runtime-exports.ts: a file of records
  'The file would be larger than {max} MB. Search for fewer records and try again.':
    'Die Datei wäre größer als {max} MB. Suchen Sie nach weniger Datensätzen und versuchen Sie es noch einmal.',
  'The file could not be made within {seconds} seconds. Search for fewer records and try again.':
    'Die Datei konnte nicht innerhalb von {seconds} Sekunden erstellt werden. Suchen Sie nach weniger Datensätzen und versuchen Sie es noch einmal.',
  "Another file is being made from this form's database. Try again in a moment.":
    'Aus der Datenbank dieses Formulars wird gerade eine andere Datei erstellt. Versuchen Sie es gleich noch einmal.',
  'The records changed while the file was made. Try again.': 'Die Datensätze wurden geändert, während die Datei erstellt wurde. Versuchen Sie es noch einmal.',
  'The labels of the records could not be loaded, so no file was made.':
    'Die Bezeichnungen der Datensätze konnten nicht geladen werden, deshalb wurde keine Datei erstellt.',

  // the server, runtime-actions.ts: an action
  'No such record. Nothing was done.': 'Diesen Datensatz gibt es nicht. Es wurde nichts geändert.',
  'The record changed since it was read. Reload it and review the changes before running this again. Nothing was done.':
    'Der Datensatz wurde inzwischen geändert. Laden Sie ihn neu und prüfen Sie die Änderungen, bevor Sie die Aktion noch einmal ausführen. Es wurde nichts geändert.',
  'This version has ended, and an action runs over the open version alone. Nothing was done.':
    'Diese Version ist beendet, und eine Aktion lässt sich nur für die offene Version ausführen. Es wurde nichts geändert.',
  'The database connection is not allowed to do this. Nothing was done.': 'Die Datenbankverbindung ist dafür nicht berechtigt. Es wurde nichts geändert.',
  'The database refused this action, and nothing was done. Running it again will be refused the same way.':
    'Die Datenbank hat diese Aktion abgelehnt, und es wurde nichts ausgeführt. Noch einmal ausgeführt, wird sie genauso abgelehnt.',
  'The database could not complete this now. Nothing was done.': 'Die Datenbank konnte das gerade nicht ausführen. Es wurde nichts geändert.',
  'The database could not complete this now: every connection for actions is in use. Nothing was done.':
    'Die Datenbank konnte das gerade nicht ausführen: Alle Verbindungen für Aktionen sind belegt. Es wurde nichts geändert.',
  'It took longer than this server allows, and the database stopped it. Nothing was done.':
    'Die Aktion hat länger gedauert, als dieser Server zulässt, und wurde abgebrochen. Es wurde nichts geändert.',
  'The connection to the database failed after the action was sent. It may have run. Running it again from what you read is safe: if it ran, it is refused as changed since it was read.':
    'Die Verbindung zur Datenbank brach ab, nachdem die Aktion gesendet war. Sie wurde möglicherweise ausgeführt. Mit dem Stand, den Sie gelesen haben, können Sie sie unbesorgt noch einmal ausführen: Wurde sie schon ausgeführt, wird sie abgelehnt, weil der Datensatz inzwischen geändert wurde.',
} as const
