# Host example

The host page, a host application's workspace over the runtime plane: what a
person does there with a published form's records, pictured as the product
draws it, how to run it from a clone, what its suites hold, and the build
the live demo serves.

`apps/host` is a host application's page, private and never published: a
workspace over the server's runtime plane, through `@formancy/data-client`
and nothing else
([0029](../decisions/0029-a-host-renders-a-published-form-through-one-client.md),
[0047](../decisions/0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md)).

```bash
pnpm build
FORMANCY_DATA_SERVER=http://127.0.0.1:4390 pnpm --filter @formancy/data-host dev   # http://localhost:4393
```

The workspace is drawn as one of two pages, and each person chooses
([0210](../decisions/0210-the-host-page-has-an-everyday-frame-over-the-same-workspace-and-each-person-chooses.md)).
The classic page has every tool in sight, each grid and the record in a
panel, and is what a host application gets. The everyday page is for
working through a list: one bar with the views, Search, As text, Display and
New record; under it the list, as wide as the window until you open a
record beside it, which Close, the cross in its corner, puts away again
([0235](../decisions/0235-the-everyday-list-has-the-windows-width-until-a-record-is-open-and-a-record-can-be-closed.md));
and at the list's foot what was saved last, its line, its pages, Download and Import CSV, and, once records are chosen, what may be
done with them. Everyday page, at the foot of Forms, goes there, and Page in
Display goes back. What is open, typed, chosen and scrolled to stays, and the
server is asked for nothing. Both are one workspace, so what follows holds on either; where it
names a place, it is the classic page's. Display holds what the classic page
keeps in three places: Density, Layout, and the grid's Columns.
On a phone the everyday page keeps two rows over the list and two under it, its pages in
sight as it opens, and *Filter as text* is in Display
([0238](../decisions/0238-on-a-phone-the-everyday-page-gives-the-window-to-the-list-and-its-pages-are-in-sight.md)).
There each thing is said once: a record's tabs are its title, and Duplicate, Delete and Close
stand at the end of their row; Forms names a form by its title, with its id only where two have
one title, and has no "Linked to"; and For the demo is the last of Display. A screen reader
still hears the record's heading, and that a record was opened
([0239](../decisions/0239-the-everyday-page-says-each-thing-once-a-record-by-its-tab-and-a-form-by-its-title.md)).

The page speaks English or German: your browser's language where it has it,
and English otherwise, until you choose one, beside your name over Sign out or
at the head of the sign-in card. The choice is kept in this browser. A link to
the page may name the language it opens in, `?lang=en` or `?lang=de`, which goes
before the browser's and after your choice
([0249](../decisions/0249-a-link-says-which-language-the-host-page-opens-in.md)). Another language draws
the page anew: you stay on your form, the open record is closed, and what you
typed and did not save is asked about first
([0241](../decisions/0241-the-host-page-speaks-the-persons-language-and-a-text-is-its-own-key.md)).
What you are refused is said in the same language, and calls a field by its key.
A reason your deployment words in the database, and what only an administrator can
put right, come as they are written; so does whatever a server of an earlier release
says of a field or a number, in English
([0243](../decisions/0243-a-refusal-is-said-in-the-pages-language-found-by-its-english-and-a-sentence-with-a-gap-says-what-it-is-made-of.md)).
What a form is called is its administrator's: its title, labels, options, views
and states are in your language where the version published holds them in it, each
as published where it does not, and Download CSV heads its file the same way. What
you search for is what is stored, in any language
([0242](../decisions/0242-a-forms-words-in-further-languages-are-part-of-its-presentation-and-a-request-says-which-it-is-answered-in.md)).
A deployment offers fewer with `languages` of `apps/host/src/host.tsx`.

A list and the conditions over it write days, times and amounts as your
browser's region does, in either language: 19.05.2025 and 4'401.50 in
Switzerland, 05/19/2025 and 4,401.50 in the United States. Nothing is rounded:
zeros past the second place are left out, a time is in UTC and says so, and the
form's own box and Download CSV hold what is stored
([0245](../decisions/0245-a-list-writes-days-times-and-amounts-as-the-persons-region-does-and-never-another-value.md)).

Sign in with a host token, and the page opens the form you opened last in
this browser, or the only one you may read, or the first you may read of
those the deployment starts with, `start` of `apps/host/src/host.tsx`. An
address that names a form comes before all of them. With none of these your
forms are the page, to choose one from
([0234](../decisions/0234-a-person-arrives-on-the-list-they-used-last-and-with-none-on-their-forms-as-the-page.md)).
Beside an open form, Forms lists the published forms you may read
([0045](../decisions/0045-the-runtime-plane-lists-the-forms-a-person-may-read-and-nothing-about-the-others.md)),
under their groups' headings in alphabetical order, each group by its
forms' titles, the forms in no group last under "Forms", and no headings
where no form is in a group
([0143](../decisions/0143-a-form-is-listed-in-a-group.md)).
A form's definition names, under each lookup, the forms you may read its
record in
([0140](../decisions/0140-a-form-names-the-forms-each-lookups-record-opens-in.md)).
Find a form, at the top of the list, narrows it as you type, to the forms
whose title or id holds what you typed in any case, a letter's marks kept,
and says how many match; Enter opens the one that matches, Escape empties
the box, and Down moves into the list, where Down and Up go on and Up from
the first comes back; while an input method composes, its keys are its
own. Under the groups, "Linked to" the open form names the forms its
fields lead to and those whose rows refer to it, each once, in words that
name it beside an arrow -- "Customer pg-customer where Order’s fields
lead", "Order line pg-order-line rows that refer to Order" -- and never
the open form itself; choosing one keeps the keyboard on that form in its
group until the form opens
([0144](../decisions/0144-the-host-lists-its-forms-by-group.md)).
A form's records are a grid, AG Grid Community, a page at a time from the
server's list
([0044](../decisions/0044-a-forms-records-are-listed-a-page-at-a-time-under-its-read-policy.md)),
searched as you type, once you stop for a quarter of a second, or at once
by Enter
([0199](../decisions/0199-a-search-is-applied-when-the-typing-stops-and-has-no-button.md)),
and sorted by any header the server says sorts. While the next page, a sort or a search is asked for, the rows on
screen stay, dimmed, and a refusal leaves them there with the server's
sentence, their pages waiting for a refused search,
filter or sort; the grid's line says what the server answered in the room's teal
for a moment, as a form's "Saved." does, and is muted after
([0146](../decisions/0146-the-page-says-what-the-server-did.md)).
The line says of how many rows the page is, *Rows 151–200 of 420.*, and at its end stand the
list's pages, where there is more than one: the first, the one before, the number of this
one, the one after and the last. Type over the number and press Enter to go to any page.
A list is counted up to 10,000 rows: past that it says *of more than 10,000*, and has no
last page ([0237](../decisions/0237-a-list-says-of-how-many-rows-its-page-is-and-any-page-is-a-number-away.md)).
A form on its way has its title in place already, *Opening Order…* under it over the lines
of a list with nothing in them ([0231](../decisions/0231-what-the-host-page-waits-for-is-said-where-it-will-stand-and-nothing-moves-as-it-comes.md)).
Space or a press opens a row under the grid, or beside it, Enter opens it and
moves there; in Separate views, one at a time as a phone shows them, a press
moves there too
([0216](../decisions/0216-in-separate-views-a-press-on-a-row-shows-its-record.md)); the record is drawn by `@formancy/react`, `@formancy/angular`
or both, as you choose with the renderer switch under For the demo, and
the choice is kept in this browser with where
you left the line between the records and the record. Beside the record, each form
whose rows reference it is a tab -- an order's lines, its deliveries --
after the record's own, which holds its form; Left and Right move between
the tabs, and Tab goes on into the one shown. A child's tab lists its rows
the first time it is shown and keeps them, a row open and what you typed in
it, while you look at another; another record opens on its own tab
([0142](../decisions/0142-a-records-child-forms-are-tabs-beside-it.md)).
Each child row opens in its own form; a new one is created under the open
record. A form generated as a section of the record -- a table whose key
is its foreign key onto the record's, holding at most one row of it -- is
its one row in its own form instead, in the record's own tab, or Add,
shown while the record as stored holds the value its generation names
([0109](../decisions/0109-a-form-whose-key-is-its-parents-is-a-section-of-the-parents-record.md)).

A child an administrator chose to save with its record -- an order's
lines, one to twenty of them, say -- is a tab whose rows are held on the
page until the record's own Save, which sends the record and every changed
row together, all stored or none ([0155](../decisions/0155-a-records-rows-may-be-saved-with-it-in-one-transaction-guarded-by-its-version-and-checked-as-a-whole.md)). Its tab is there at once, a new
record's too, and lists the record's rows as the record opens. Each row's
change is said in its own column -- New, Changed, To be deleted, Changed by
someone else -- and a line under the heading says how many rows there are,
the fewest and the most the record holds, why Add or Remove is not there,
and what is held, with Go to Save beside it, which shows the record's tab
and puts the keyboard on its Save and sends nothing. Add starts a new row
on a rail below the grid with the keyboard in its first field; a row opens
there by a click, Space or Enter -- in Drill down too, on the record's own
level rather than a level below -- in its own form without the field
naming the record, which the save fills in; Done closes it, sends nothing,
and gives the keyboard back to its row. Remove marks a row to be deleted
and becomes Undo remove, the keyboard left on it; nothing asks first,
because nothing is deleted until Save. There is no Add at the most rows
the record may hold, no Remove at the fewest and no Undo remove at the
most, and none of them where the server says you may not -- you may take
off a row you added and not yet saved where you may not delete a saved
one -- which the line says. A row whose form refuses its answers is
opened with its problems and nothing is sent; a refusal about a row opens
that row with the server's words, and one about the rows' count is said
on the tab, the keyboard there. While the save is out you can go on
typing in any row, but a row in that save has no Remove until it is
answered, and the other renderer's Save sends nothing. Every save moves
the record's version, so saving lines of an order someone else saved
since is stale even where the two of you changed different lines: where
you changed only lines, Keep my line changes reads the order again and
keeps each change at the version it was read at -- asking first if you
typed into the order itself since, which it drops -- and Save stores them;
but a line the other person changed too, said Changed by someone else, is
refused at that line until Load this line takes it as stored, or takes it
off the page where it was deleted. Load the saved record asks first where
the rows hold changes. Such a form opened on its own says its rows are
added and removed with their record, and that a change made there is
saved by itself, and offers no New and no Delete.

A form that is its own child -- an employee and their manager -- shows its
records as a grid or as a tree: the records with no parent, and under each
record, once it is expanded, those naming it
([0110](../decisions/0110-a-form-that-is-its-own-child-is-shown-as-a-tree-of-its-records.md)). The
records and the record are stacked, the records above, side by side, or
separate views, and the address says which form and layout, never which
record. Stacked is where a page opens with no layout in its address and
none kept -- Separate views on a phone -- and in it a line between the
records and the record shares the window's height, as Side by side's
shares the width: drag it, or press Down and Up a step and Home and End
to its limits, the Records panel as tall as it says; in a window about
30.5rem tall or less there is no line, and the panel is as tall as what
it holds. The layout you choose
is kept in this browser, and a page whose address names no layout opens in
it; one that names a layout opens that one and keeps nothing, and Drill
down reached by a lookup's Open is not kept
([0145](../decisions/0145-the-layout-is-the-persons.md)). Density, at the
foot of Forms beside Sign out, is how close together the page is drawn:
Comfortable, Compact or Dense, rows of 40, 32 or 26 pixels, the controls
and the space around them with them, and text the same size in all three.
It is Compact with a mouse and Comfortable under a finger until you choose,
and then yours, kept in this browser. Changing it asks the server for
nothing and leaves the page where it is, a cell you are typing in too. The
record's own form does not change
([0209](../decisions/0209-a-person-chooses-how-close-together-the-host-page-draws-its-records.md)). For the
demo, one closed button at the end of the record's header, holds the
renderer switch and Record token, which loads a record by its token and
says how one is typed; it stays as you left it in this browser (0146).

Everywhere on the page a record is called what the list calls it: the
form's title and the record's key, "Order 38", or "Order line 1, 2" where
the key is of two columns. The same key as a program sends it is the
record's token, `k1:38` or `k1:1,2`. Record token is where you type one, and
two more places show one, since they read it back: a filter written as
text, where the page has no label for a lookup's record, and a CSV file
([0218](../decisions/0218-the-host-page-calls-a-record-what-the-list-calls-it.md)).
A record you open has the names its list shows, of its customer say, from the
start; a name the list does not show is asked for first, for a second at most
([0232](../decisions/0232-a-record-opens-with-its-lookups-names-from-the-list-that-said-them-or-asked-for-before-it-is-drawn.md)).

Drill down, the fourth layout, shows one level at a time: the records, the
record, a child row of it with its own children in tabs beside it, and so
on as deep as the forms go -- an employee, an order it approved, that order's line. Opening a
row goes down a level, and a trail above says where you are, each level
above a button back to it; Back and Forward move between the levels too.
A record is named in the trail by its first required plain text field, a
customer by its name, or else by its key. Going up keeps the levels
below as they were, typing included; going down elsewhere asks first when a
level below holds unsaved work, and deleting a row a level below holds
names that work in the delete's own confirmation, dropping nothing unless
you delete it
([0094](../decisions/0094-a-held-rows-delete-names-the-levels-it-drops-in-its-confirmation.md)).
The levels are in the page's memory, so a reload starts on the records
([0090](../decisions/0090-a-hosts-workspace-can-drill-down-one-level-at-a-time-with-a-trail-back.md)).
Where the policy holds a record's state to its moves and you may move it to
one or two others from where it is, a button for each stands under the
state: "Mark as placed". One press takes a step you may move straight back,
and Undo is there if it was the wrong one. A step you may not, "Mark as
shipped", asks first, under the button, with the keyboard on the question,
which says "You cannot move it straight back.": Tab reaches Keep it, then the
answer, and Escape is Keep it. While another save of the record is unanswered
every step asks, and its answer waits for it. With anything typed into the
record, or a row saved with it changed, it is "Save and mark as shipped", and
one save stores both. That save is Save's, and so is what the page says of it;
where nothing could be sent -- a required field empty, say -- the state goes
back to where it was. While its save is out "Saving…" stands under the button,
and once it is stored "Marked as placed.", with the keyboard on it if it was on
the button, until you choose another state, take the save back or open the
record again. A new record has no step until it is saved, nor has one that may
go to three states or more. After a step, or a save or an Undo that moved the
state, the form offers what the state the record is in does, its buttons and its
choice: place an order, then ship it. If you had typed something by then, it
follows once you save that. A state you cannot move it from is shown alone, and
cannot be changed
([0213](../decisions/0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md),
[0220](../decisions/0220-a-step-with-a-way-back-is-taken-at-once-and-the-form-follows-its-records-state.md)).
Enter in a box of the form saves the record, as Save does, and as it saves a
row edited in the list; in a text of several lines it begins a new line
([0247](../decisions/0247-enter-in-a-records-form-is-its-save.md)). In a box for a
number, 72,5 and 72.5 are the same number, and a fraction is refused where the
column holds whole ones. An amount is typed with a point.

Once you have saved a record, a line says so and names what you changed --
"Saved Order 63 (Order date)." -- with Undo beside it. It is under the
list where the list is beside the record or alone in the window, one Tab from
it, and at the window's foot everywhere else, on a phone too, one Tab from
Save. It stays until you save, create, delete or run something else, open
another form or sign out; opening another record, paging, sorting, filtering
and changing the layout or the page leave it there. Undo saves once more: what
your save changed goes back as it was, a row saved with the record too, and
what you have typed since stays in the form, unsaved. The line then says what
was taken back, and offers nothing further. Ctrl+Z, Cmd+Z on a Mac, is that
Undo wherever the keyboard is but in a text field, unless you have typed
something you have not saved: then, and in a text field, it takes back typing,
as anywhere.

A record somebody changed since is left as it is: "Not taken back: this record
has changed since.", with Load the saved record beside it while the
record is open, which drops what you have typed and not saved. Where any of a save cannot go back the line offers no Undo and says why:
a field you write and may not read, a state you may not move back -- "You
cannot move it back from shipped." -- a version that has ended, or a row added
or deleted with the record. An Undo whose answer was lost is not sent again:
Check whether it was taken back reads the record and says what it shows
([0217](../decisions/0217-the-last-save-is-said-in-sight-of-who-made-it-and-an-ordinary-second-save-takes-it-back.md)).
For each lookup of a record, the paper offers one Open per form you may
read its record in -- "Open in Order (pg-order)" says the id where two
forms share a title, and "Open Approved by in Employee" the lookup where
two lookups open in forms of one title -- on the answer the field holds
now, saved or not. The first form's sits beside the lookup's box, joined
to it: a button showing an arrow leaving a box, named by those words and
showing them as its hint under the pointer, and the next stop after the
box for Tab. While the lookup is empty it is there, unavailable, and
pressing it does nothing. A lookup whose record opens in more forms
offers the others under the field, in words, while it holds an answer
([0157](../decisions/0157-a-lookups-first-open-sits-beside-its-field.md)).
Open shows that record a level below, in that form, from any layout,
which becomes Drill down; a record the form does not show you leaves you
where you were, saying so
([0141](../decisions/0141-a-lookups-record-opens-below-the-record.md)).
In every layout Back goes on past the open form's earlier views and
levels, one press each, to the form before
([0097](../decisions/0097-back-goes-on-past-the-open-forms-own-entries-in-every-layout.md)).

A column is filtered from its header: the funnel beside its name, or
Alt+Down with the keyboard on the header, opens a small panel under it with
what fits the column. Text is found by what it contains; a number or a day
by From and To, a day in your browser's own date control, a time by whole
days, on the clock the panel names; a state or a list by the values you
tick, one or several, and a yes or no by one; a lookup by searching for its
records, each of which Enter takes, ticked under the box, and the next Enter
applies
([0208](../decisions/0208-a-columns-panel-ticks-several-of-its-values.md)). A column that may be empty also offers Empty and
Not empty. Done or Enter applies it and lists the grid again from its first
row, and Clear takes the column's condition away; Escape, Close or a press
outside changes nothing. The keyboard then is back on the header, and the
funnel is filled while its column is filtered. A value the panel cannot
read is said in the panel, on its box, and a condition no control of it
shows -- over 1000, where From means at least, or several numbers -- is said
there and kept until you set your own
([0205](../decisions/0205-a-column-is-filtered-from-a-funnel-in-its-header-and-the-typed-line-is-behind-as-text.md)).

As text, beside the hint, shows the whole filter as a line you can type --
`status = placed and amount > 1000` -- and `/` shows it and puts the
keyboard there, in the Records panel. Each field the server offers a filter
on is named by its label as you would type it (`order_date`), or by its key
where two labels would say one name. A condition is a name, `=`, `>`, `>=`,
`<`, `<=` or `contains` and a value, quoted where it holds a space, or a
name and `is empty` or `is not empty`, and conditions are joined by `and`;
two comparisons on one field are one range. `or` joins several values after
one `=`, and nothing else: `status = placed or shipped` keeps the rows with
either, at most 100 values in the whole filter
([0206](../decisions/0206-a-filters-condition-may-hold-several-values-of-a-field.md)).
As you type, a list under the
line offers what may come next: the fields with their labels, a field's
operators, a state's or a list's values, yes or no. Enter applies the line,
and a line the page cannot read keeps what you typed, marks what it is
about and says why -- `1'000` is written `1000`, and `1000,50` is taken as
`1000.50`, but not `1,234`, which may be either number; an edit you leave
unapplied is dropped when the filter changes elsewhere. Esc twice gives the
keyboard back to the grid. The line alone filters by a column you have
hidden or by what a lookup shows
([0131](../decisions/0131-a-person-types-a-grids-filter-as-a-line-and-sees-each-condition-as-a-chip.md)).
`=` on a cell keeps the rows with its value, and the keyboard comes back
to that cell to point at the next
([0133](../decisions/0133-a-cell-filters-by-its-value.md)).
Each condition applied is a chip in words -- "Amount is over 1000" -- with
its own Remove, and Clear filter removes them all; either offers Undo
until the filter changes some other way, and a list nothing matches
offers to try it without its last condition. The line names a lookup's
record by the label the grid shows (`approved_by = grace`) or by whether there is one (`approved_by is
empty`); `=` on a lookup's cell takes its record
([0135](../decisions/0135-a-lookup-field-filters-by-the-record-it-refers-to.md)),
and its header sorts by what it shows, its first display column
([0136](../decisions/0136-a-lookup-field-sorts-by-what-it-shows.md)).
The line also takes a condition on a column a lookup shows,
`customer.name contains muster`, which keeps the rows whose customer's
name holds it among the customers the lookup may show the person, its
chip saying "Customer › Name contains “muster”"; a column of the
customer the form does not show is no field, `is empty` is never asked
through a lookup, and a published view cannot name one yet
([0139](../decisions/0139-a-lookups-shown-columns-filter-its-records.md)).
The line and the funnels offer
every field the server offers a filter on, less any the form's
administrator left out in the studio's List views, though a view may
still filter on one, which is then a chip and not in the line
([0123](../decisions/0123-an-administrator-chooses-the-fields-a-forms-filter-panel-offers.md));
a timestamp's range is whole days, in UTC for an instant, as the grid
shows times, and its chip says so. The grid's line says which fields
filter it. A value the server cannot hold is its sentence on the grid's
line, with what you typed still in the filter line. The panel that
built one condition from menus is retired
([0134](../decisions/0134-the-build-a-condition-panel-is-retired.md)). A child section's
filter is its own, and opening another parent starts without one; the
filter is in no address, so a reload or another form starts without the
conditions you typed
([0104](../decisions/0104-a-list-and-a-browse-are-filtered-by-conditions-on-their-columns.md)).

Where the form's administrator named list views, or you keep some, a row
of buttons named Views, after the search and first in a child section,
offers All records, each view the server offers you by its name -- those
for one of your roles and those for everyone, which the administrator
decides per view in the studio
([0124](../decisions/0124-a-list-view-may-be-offered-to-some-roles-and-open-their-grids.md))
-- and then yours. The button pressed is the view the grid lists. The row
is one Tab stop, on that button: the Left and Right arrows, Home and End
move along it and send nothing, and Enter, Space or a click on another
view sets the grid's filter and sort at once, in one request, and keeps
the keyboard on its button, pressed now: the chips and the line show its conditions and
the headers show its order. Where the buttons do not fit on one line, the
row wraps onto more, down to a phone's 320 pixels
([0196](../decisions/0196-a-grids-views-are-a-row-of-buttons-and-a-press-shows-one.md)).
Any condition you add or header you press presses Your own filter and
sort, last in the row, and the view's own conditions and order press the
view again; a press on another view replaces your own filter and sort at
once, so save them first to keep them. A grid opens on the view marked to
open it, and on every record where that view names a field you may not
read, which is then not offered to you at all. A view counted from today
is today's when you open the form, and one that is yours compares with
what your sign-in carries
([0125](../decisions/0125-a-list-view-may-count-days-from-today-and-compare-with-the-signed-in-persons-attribute.md)).
No view is kept in the address
([0105](../decisions/0105-a-forms-list-offers-views-its-administrator-named.md)).

While the filter and the sort are your own, "Name of your view" and Save
as view keep them as a view of yours: a button of the row, its name in
italics, which a screen reader names "Your view" and its name, pressed in
this grid with the keyboard on it, and offered at once in every grid of
that form on the page
([0128](../decisions/0128-the-grids-of-an-open-form-share-a-persons-own-views.md)),
and in every one you open from then on, on any device you sign in from.
While one of yours is pressed, Remove your view lets it go, from every
grid of the form, and the keyboard goes to the button pressed then or,
where no row is left, to the name box. The server keeps them for you alone, and only what your own list could run: a
view the form already offers, or one you already keep, is refused in a
sentence on the line under the row, and you keep at most twenty of a
form. Your browser keeps none of them
([0126](../decisions/0126-a-person-keeps-their-own-list-views-on-the-server-for-themselves-alone.md)).

Columns, between the views and the filter, lists the grid's columns: Show one
or not, move it up or down, all by keyboard, or Reset columns for the
form's order; the last one shown stays, since a row opens through its
cells. Your browser keeps, for each form, the columns you arranged, the view you
showed by its name or else your sort -- All records included, over the
form's default -- and opens the grid on them next time. It keeps no value
you typed into a condition of your own, so your sort comes back without
them; it is this browser's, not yours on another device, and anyone else
signed in on it shares it. A hidden column is still in Download CSV
([0106](../decisions/0106-a-hosts-grid-keeps-its-columns-sort-and-view-in-the-viewers-browser.md)).

A column is as wide as you make it. Drag its header's edge, press Alt and
an arrow on its header, or, in Columns, press its minus or plus, a step
a press, which the panel's line says in pixels, and Fit to size it to
the rows shown; Reset columns gives every column back to its content. A
column is never narrower than its header's longest word, and has a
widest. Your browser keeps the widths with the columns, so the next page,
a reload and Drill down open at them, and the grid never sizes them away.
Like the rest, they are this browser's, not yours on another device; a
click or a double click on an edge changes nothing
([0151](../decisions/0151-a-person-sets-a-grid-columns-width-and-the-browser-keeps-it.md)).

Download CSV, beside New record in the Records panel and beside each child
section's New, saves one file of the records that grid lists, as the server
makes it: the search you submitted, not what the box holds, the grid's
filter and sort and, in a child section, its record, whose column the file
keeps
([0079](../decisions/0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md),
[0080](../decisions/0080-a-host-downloads-the-records-its-grid-lists-and-the-browser-saves-the-servers-file.md)). It is there wherever the form's records can be listed,
and not under a record not saved yet. While the file is made its line says
so and a press sends nothing; once it is made the line names it and the
browser saves it as `<form id>.csv`; a refusal is the server's sentence,
and pressing again asks again. Leaving the form or signing out stops a
file in the making without a word, and so does opening another record for
its child sections' files. The line names the file, not how many
records it holds, and says the page handed it over, not that the browser
kept it.

Import CSV, after Download CSV in the Records panel's head, creates the
form's records from a CSV file, where the form's policy grants you
`bulk.create` ([0185](../decisions/0185-the-host-page-creates-records-from-a-csv-file-after-the-person-maps-its-columns-and-sees-what-each-line-will-do.md)). It is not on a child section, a Drill
down level or the records shown as a tree; a run begun in the grid goes
on when the tree is shown, and the tree reads its records again once it
has created some. It opens a region under the head, with the keyboard on its
heading, and asks for the file at a native file input, "CSV file": UTF-8,
a comma or a semicolon between cells, up to the size a download may be.
A file Download CSV made is matched to the form's fields by its headers
and checked at once, with Change the columns; any other file gives each
of its columns a field at a select named by its header -- Not written,
or a field you may write on create, a lookup by its label or by its key
-- and a field chosen for two columns is said at both. Every line is
then checked, a page at a time, writing nothing, with a progress bar and
Stop, and the preview asks "Create 2 Order records?": what each column
does, each refused line by its number with its field's heading in the
server's words, and a grid of the lines with what each will be. Create
them creates each line on its own, a page at a time, so a line the
database refuses leaves the others created and nothing is undone; the
end says what became of every line, and Download the refused lines and
Download the lines not created save a file of those lines with why, to
mend and choose again. A line is numbered as a spreadsheet numbers its
rows, the header row 1. Stop stops after the page out and Continue sends
only the lines not sent; an answer the network lost offers Check them,
which asks the server what that page did and sends nothing again. A page
out, or lines that may have been created, are asked about before another
form, Back or Sign out; anything else the guard hears closes the region
and forgets the file, as a reload does.

The open record's row of the Records grid is its form's draft too
([0179](../decisions/0179-a-grid-edits-the-open-records-cells-and-saves-its-row-when-it-is-left.md)). F2 or a double click on one of its cells edits it there, in an
input, a checkbox or a select named for the field and the record --
"Group, Order 9" -- and as the keyboard reaches a cell the grid says
"F2 edits it", or "F2 edits it in the record's form" on a textarea, a
time, a timestamp or a lookup chosen from a list, where F2 takes the
keyboard to that field of the form -- and, on the lookup, the grid's line
says why. On another row F2 opens that record first, as Space does,
and edits the cell once it is read. Typing a character starts nothing,
so `=` still keeps a cell's value as its column's condition. What a cell
is edited in, and whether it is, is what the form draws: a field written
on create only, one you may only read, one the database writes or a state
with nowhere to move is never edited, and F2 there says why. In an editor
Tab and Shift+Tab go to the row's next and previous editable cell, and
Escape gives that cell's typing up, the row's other changes kept; a
problem your typing makes is said on the editor, which keeps the
keyboard though the form's list of problems appears. The row
is saved when you leave it -- the keyboard or a press on another row, Tab
past its last editable cell, Enter -- by the form's own Save, which its
pane says; while it is out the row says Saving…, and the next row waits
for its answer, as it does while you have pressed the form's Save
yourself. A row whose typing in its cells you gave up with Escape is not
saved by leaving it: what you typed in the form alone is asked about, as
it always is. Saved, the row shows what is stored where it is, and the
line of the last save says "Saved Order 9 (Group)." with its Undo, the
page not read again, so the row keeps its place until it is. Not saved, its
first cell says so and the grid's line why: a stale save keeps its changes, which
Load the saved record in the record's notice discards; an invalid one
puts the keyboard back in the cell to fix and names the rest, which the
form shows. Under Both the grid edits the React form; in Drill down every
cell is edited in the form; child sections' grids are not edited in their
cells.

A new record is a row of the Records grid too
([0180](../decisions/0180-a-new-record-is-a-row-pinned-under-the-page-and-tab-past-its-last-cell-creates-it-and-opens-the-next.md)). New record, Duplicate record, or Tab past the last
cell of the page's last row draws it pinned under the page, its first cell
saying New record and its cells what the form starts with -- a default, a
copy's answers -- edited as the open row's are, its editors named
"Status, new record". The arrows reach it from the page's last row, and the
grid's line says what it is and what its keys do. Tab past its last cell
creates it: the row stays where it was, saying Created and its key, the
line says "Created Order 51.", and a new record opens under it with
the keyboard in its first cell, so you can type one record after another.
Enter creates it and ends the edit. Both create it even where you typed
its answers in the record's form rather than in its cells. In Drill down
a click or Space on it goes down to the record, as on any row. A field the
create needs that the grid
does not show -- a column you hid, a lookup chosen from a list -- is named
on the line as the record's form's to fix. Records created there stay under the page until it
is read again -- a page turn, a search, a sort, a filter, Ask again, the
form's Save -- when they take their places in the list; where the grid has
no room for them all, the oldest go first. A create whose answer was lost
keeps the row, which says it may have been saved, and nothing more is
created from it until the record's notice has checked. A row under the page
has no box and no Delete, and `=` keeps none of its values. Where you may
not create, or where a together child requires rows of a new record, there
is no new row: New record empties the form, as before.

A lookup whose form offers only some rows to pick -- "active customers
only" -- offers only those in its search, in the form and in its cell,
and still names the customer a record already holds outside them, which
a save that changes something else keeps; a customer picked while
offered and no longer offered by the time you save is refused on
Customer, as one deleted meanwhile is
([0189](../decisions/0189-a-lookup-offers-a-person-only-the-rows-its-condition-admits-and-a-value-already-chosen-stays-and-shows-its-label.md)).

A lookup narrowed by another field of its record -- a town of the region
chosen -- offers the towns of the region the form holds now, in either
renderer and in its cell of the Records grid, which send the region with
every search; with no region it offers nothing, and says only that
nothing matches. Choosing another region in either pane clears that
pane's town in the same change, and the town then offers the new
region's; saved so, the record holds no town. A
record that already holds a town shows its name whatever its region, a
save keeps the pair it holds, and a save that changes neither the town
nor the region keeps a pair that already disagrees
([0191](../decisions/0191-a-lookup-may-be-narrowed-by-another-field-of-its-record-and-a-save-checks-the-value-the-record-will-hold.md),
[0193](../decisions/0193-a-form-that-narrows-a-lookup-is-generated-in-spec-7-and-the-host-page-forwards-its-answers.md)).

A lookup the record's form searches is edited in its cell, in the open
record's row and in the new record's
([0181](../decisions/0181-a-lookup-is-edited-in-its-cell-by-a-combobox-over-the-forms-lookup-source.md)). F2 or a double click opens a combobox named for the field and
the record -- "Customer, Order 9" -- on the name the cell shows.
Typing searches as the form's Customer does, a quarter of a second after
you stop, and its list says what the form's would: that it is searching,
that there are more than it shows, that nothing matches. The arrows move
through the list while the keyboard stays in the box; Enter puts the
customer into the record's form -- the form's Customer shows it -- and its
name into the row, and Enter again saves the row. Tab and Shift+Tab take
the customer you moved to and go on to the next cell. Escape closes the
list, and Escape again gives the cell up, putting back the customer it
held. Text that names no customer is never written: leaving the cell
keeps its customer, and the grid's line says to choose one of the options
offered. A search the server cannot answer changes nothing, and the line
says the options could not be loaded. The new record's row searches as
the new record's form does. A lookup chosen from a list rather than
searched is still chosen in the form, and F2 on its cell says so.

Where the server offers you delete, the open record's header has Delete
record, a child row's its own Delete, and each grid row a Delete button
named for its record, which the arrow keys reach without making the grid
more than one Tab stop; no key deletes. Each asks first, in place under
what you pressed, naming the record and saying what the delete also does
-- other records deleted with it, or the database keeping it while others
refer to it -- in the server's terms, never which tables or how many, and
listing any form of it that holds unsaved work; Keep it comes before Delete
it. A row's delete names the version the row was listed with, the open
record's the newest its forms heard. Once it is
deleted, the grid says so, with the keyboard on its heading; a record the
delete cannot find is closed, never called deleted; a refusal is said in
the server's words; and a deletion whose answer was lost may have been
done, is checked by reading the record, and is repeated only after asking
again
([0053](../decisions/0053-a-host-deletes-a-record-from-its-detail-or-its-row-after-a-confirmation-in-place.md)).

Each action the server offers you on the form over the open record -- a
routine the database keeps, which an administrator bound to it -- is a
button in the open record's header, named by its label, and only there:
a child row and a Drill down level offer none, and an action over the
records you choose is above the grid, below
([0165](../decisions/0165-an-action-runs-over-a-selection-of-up-to-a-page-of-records-in-one-transaction-locked-in-key-order-all-or-nothing.md)). Pressed, it asks in place under the header,
with no overlay: first its dialog, where it has one, drawn by the
renderer you chose -- React where both are shown -- on its own paper,
with Continue; then a confirmation, which names the action and the
record, says the sentence its administrator wrote or that it runs in the
database and this page cannot take it back, and lists any form of the
record holding unsaved work, which the record read again after the run
replaces. Keep it comes before Run it, and Escape is Keep it. While a
save of the record is out, Run it says so and sends nothing, and while
the run is out the record's Save says it sent nothing. Once it ran, it
says the administrator's sentence or "Done." in teal for a moment, and
the record is read again, with its row, and the grids of its sections
where the action names them, so the next Save names the version the run
moved. The forms the confirmation listed are read again without asking
you a second time; a form you typed into while the run was out is asked
about first, and until the record is read again its Save sends nothing
and says so. If the page is asking you about something else as the run
answers -- another record you asked for meanwhile -- that question keeps
the keyboard, and the record is read again once you answer it, unless
your answer moved on. A read that is refused is said, with the saved
record offered. A refusal
is said in the server's words, one the database's rules worded for you
followed by "This reason is the database's own.", and a stale one offers
the saved record; an answer it refused by a dialog's field goes back to
the dialog. A run whose answer was lost may have run: Check whether it
ran reads the record, and only where it is still at the version the run
sent does it offer Run it again, which sends that version -- so if the
first ran after all, the second is refused as changed
([0162](../decisions/0162-the-host-page-runs-an-action-from-the-open-records-header-after-its-dialog-and-a-confirmation-in-place-and-reads-the-record-again.md)).

Where the form offers you an action over the records you choose, the
Records grid's first column, Choose, holds a box on each row you could
run it over -- "Choose Order 7", named as the row's Delete names its
record -- and a bar above the grid holds a button for each such action,
a line that says how many are chosen, Choose every record on this page
and Clear the choice. The arrow keys reach a row's box as they reach any
cell, and as they arrive the grid says that Space ticks or unticks it --
on a row's Delete, that Space or Enter asks to delete it. Space ticks it
and opens nothing, and Tab leaves the grid in one stop, as from any
cell; Space on another cell still opens the record. A choice is of the
page shown: another page, a search, a filter, a sort or a view clears
it, and the bar's line says so; the same page read again, after a save,
keeps it at the versions read then, and a save of the open record moves
the version it is sent at. An action pressed with nothing chosen says
what to do first and sends nothing, and Clear the choice that there is
nothing to clear, each again at every press. Pressed with records
chosen, it asks as the header's does, under the bar: its dialog, then a
confirmation that counts the records and, where the administrator wrote
no sentence of their own, says that if one is refused, none of them is
changed. Either stands only while the choice does: tick or untick a
box, clear the choice or show another page, and it closes, nothing run.
Once it ran, "Done. It ran over 3 records.", the page read again and
the choice cleared -- and the open record read again, where it was one
of them. A refusal about some of the records names them and says
nothing was done to any, all of it said as the keyboard lands there,
and offers Read the page again, never a run again past it; a run whose
answer was lost is checked by reading each record, and run again only
where none moved. Only the Records grid offers a choice -- a child section
and a Drill down level offer none -- so more than a page of records is run
a page at a time
([0166](../decisions/0166-a-person-chooses-a-pages-records-by-a-column-of-boxes-and-runs-an-action-over-them-from-a-bar-above-the-grid.md)).

Where the form lets you delete the records you choose together, the bar
holds Delete the chosen…, with the same boxes, drawn for it alone on a
form with no action over them. Pressed with records chosen, it asks under
the bar -- "Delete 3 chosen Order records?" -- that each is deleted on its
own, at the version this page read it at, one that cannot be named and
the others deleted, and what deleting them also does in the words a
delete of one says it, records that refer to one deleted with it only
where the form's policy names that; it lists the forms whose unsaved
changes go with the open record where it is chosen, and Keep them is the
next Tab. It stands only while the choice does, waits for a save of the
open record out, and while it is out that record's Save and a second
press send nothing. Answered, it says "Deleted 2 of 3 records.", each
record not deleted by name in the server's words, and "Not sent, so not
deleted: …" for any the request stopped before, as the keyboard lands
there. The page is read again: the records deleted leave the choice, the
open one closed as a delete closes it, and those not deleted stay chosen,
the bar naming them and each box's title saying why. An answer that was
lost offers Check them, which reads each record and says whether it is
still stored or gone -- by this deletion or somebody else's, which the
page cannot tell -- and nothing is sent again; the open record it finds
gone stays open while its forms hold work, typed once the lost answer
gave its Save back, until you press Close the record
([0174](../decisions/0174-the-host-page-deletes-the-chosen-records-of-a-page-and-the-studio-grants-who-may.md)).

Where the form lets you change the records you choose together, the bar
holds Change the chosen…, before Delete the chosen…, with the same boxes.
Pressed with records chosen, it asks under the bar -- "Change 3 chosen
Order records" -- with a box for each field you may set, none ticked; each
field you tick is drawn on paper below, by the renderer you show, React
where both are, a lookup with its own typeahead, a yes or no starting at
no, and Status as the states some chosen record may move to, which must be
given; where none of them may move from the state it is in, Status's box
cannot be ticked and says why. Continue runs the form's own checks on
what you gave, then the confirmation, "Change 3 chosen Order records?",
says each field and its value -- "Notes: cleared" for one you ticked and
left empty, which empties it in every record, though the server refuses
the whole change where the column may not be empty -- that each is
changed on its own, at the version this page read it at, one that cannot
be named and the others changed, and that Status moves from each record's
own state; it
lists the open record's forms whose unsaved changes go when it is read
again, and Keep them is the next Tab. It stands only while the choice does,
waits for a save of the open record out, and while it is out that record's
Save and a second press send nothing; a deletion and a change of the
choice are never out at once. Answered, it says "Changed 11 of 12
records.", each record not changed by name in the server's words -- changed
since, a move its state may not make -- and "Not sent, so not changed: …"
for any the request stopped before. The page is read again: the records
changed leave the choice, those not changed stay chosen with why on their
boxes, and the open record changed is read again into its forms -- where
that read is refused, the region says so, its forms left at the version
from before the change. An answer that was lost offers Check them, which
reads each record and says whether it is still at the version you saw,
changed since -- by this change or somebody else's, which the page cannot
tell -- or no longer found, and nothing is sent again
([0176](../decisions/0176-the-host-page-changes-the-chosen-records-of-a-page-and-the-studio-grants-who-may-and-in-which-fields.md)).

New record, and a child's new row, start each field at its column's
constant default where the form has one -- an order at `draft` -- and a
save that leaves it sends it. New record starts a field at the starting
value the form's administrator chose over its column's instead
([0150](../decisions/0150-an-administrator-gives-a-field-another-starting-value.md)). A record you open, a Duplicate and a form
discarded back to start as they were handed in, never at a default; a field
you may not give on create, and a state a create may not start the record
in, start empty, and the database fills them as before
([0149](../decisions/0149-a-new-record-starts-with-its-columns-constant-default.md)).

Where the server offers you create, the open record's header also has
Duplicate record. It reads the record again and opens a new record in every
form holding its answers, but for its key and whatever the database fills
or you may not give, with the keyboard on the new record's heading, and the
line names the values that were not copied. It asks first, as New record
does, when a form holds unsaved work, and copies what is stored, not what
you typed. Nothing is saved until you save; the copy's child sections list
rows once it is, and a child row has no Duplicate of its own
([0107](../decisions/0107-a-record-is-duplicated-into-a-new-one-of-the-fields-the-server-names.md)).

Each form keeps its own draft and version, so loading one record into both
renderers, saving in one and then in the other is the stale case: the
second keeps what was typed, says so, and offers to load the saved record. A
selection the server refuses is said on the field.

The form stays editable while a save is out: what is typed meanwhile is kept
and said to be unsaved, a second press sends nothing and says so, and an
answer that arrives after the form was replaced is said on its line. An instant
or a time the person may read and did not change is never written back, so a
save keeps the fraction and the seconds the database holds, and a form whose
only change was such a field says it was not saved, because nothing changed
([0040](../decisions/0040-instants-and-times-are-read-to-the-shape-and-an-unedited-one-is-never-written.md)).

Anything on the page that would drop a form holding unsaved changes, a save
still out or a save that may have been stored -- another row, New record,
Load, Duplicate record, another form, Back, Sign out, a child row, hiding a renderer, or a
record created in one renderer, which the other then opens -- asks first,
naming a record whose rows hold changes with them -- "Order 7 with 2
Order line rows added and 1 to be deleted" --
and names what was typed while it waited before discarding it; a record
whose read answers after you have moved on is not opened over what you
typed since. A reload or a closed tab does not ask.

Where nothing but a save still out would be lost, the page asks nothing: press
Save and then the next row, or New record, and it opens once the save is stored. If the
save is refused, or you typed something after it, the page asks then. Press the
same thing again after a second, and it asks at once, so a slow server never
holds you ([0223](../decisions/0223-a-request-made-while-a-save-is-out-waits-for-its-answer-and-is-asked-about-only-where-something-would-be-lost.md)).

A save the server refuses because the table changed under the form is said in
the server's sentence, which names no column, and what was typed stays in the
form ([0041](../decisions/0041-the-runtime-refuses-what-drift-blocks.md)).
Of the host page's suites and checks, only that picture's check below holds
the page to it, and on PostgreSQL alone
([0038](../decisions/0038-readme-pictures-are-taken-by-a-script-and-held-to-the-text-they-show.md)).

A save or a delete the database's own rules refuse in words written for you
-- a trigger whose error starts `formancy: refused: ` -- says that reason
exactly as the trigger wrote it, under "Not saved" or "Not deleted", then
"This reason is the database's own.", since it is the one sentence there
the server did not write; the keyboard goes to it, as to any refusal, and
what was typed stays in the form. A reason that names a column is said on
the field bound to it instead, as any field's refusal is, and the form's
line says "Not saved.", the reason and "This reason is the database's
own." Any other refusal a trigger raises is said in the server's
sentence, as before
([0156](../decisions/0156-a-trigger-can-refuse-a-write-in-words-the-person-reads.md)).

A field its person may write in no operation -- a tenant pinned to the
token, a field the policy lets them read and not write -- is drawn
disabled and is in no save the page sends
([0117](../decisions/0117-a-form-names-what-each-write-accepts-and-a-host-page-sends-nothing-none-accepts.md)).
A loaded record is drawn for its update: a field written on create only
-- Customer, Order date, Amount and Created by for the order form's own
account -- is disabled there, and writable on a new record
([0122](../decisions/0122-a-host-page-draws-a-saved-record-for-the-update-and-a-new-one-for-the-create.md)).

What it does not do yet: no undo past the last save, nor of a create, a
delete, an action or a change of chosen records, no deletion of chosen
records past the page shown, no file of a record
and all its children at once, no copy of a record with its children, no
update of records from a file, and no file created all or nothing; and
on a record just created in a form that holds no state to moves, a field
written on create only stays writable until the record is opened again, and the
server refuses a changed one.

In a real host the application's own session supplies the token; the page asks
for one because it has none, holds it in memory only, and forgets it on a
reload. As with the studio, the page is served from the server's origin: in
development Vite proxies `/v1`, and in the composed stack the same
`deploy/web/nginx.conf` serves it at `/host/`, which the getting-started
guide's section 5 uses, under the same Content-Security-Policy as the
studio
([0083](../decisions/0083-the-studio-and-the-host-page-are-served-under-a-content-security-policy-each.md),
[0258](../decisions/0258-the-host-page-and-the-live-demo-keep-style-src-self-because-ag-grid-loads-static-css.md)).

The pictures below begin with the exact values, the fixture's order whose
id is 2^53+1 and whose amount is the largest `numeric(18,4)` holds, under
both renderers, which was the README's first picture; the README now opens
on this page's workspace over invented orders, and its *How it works*
pictures one of them open, drawn by React
([0168](../decisions/0168-the-readme-pictures-the-workspace-a-buyer-meets-and-each-step-of-how-it-works.md)).
After the states where the page is careful come Drill down, a person's own
view and Columns, over the same invented orders. A tree and a state's
moves are not pictured: the pictures' account may not read the employees,
the one table that is its own child, and a picture draws a select closed
([0169](../decisions/0169-the-guides-pages-picture-drill-down-a-persons-own-view-columns-and-a-starting-value-and-the-camera-waits-two-frames-between-shots.md)).

<!-- generated by scripts/pictures/readme.mjs from scripts/pictures/scenes.json: host; do not edit -->

<img src="../images/readme/host-everyday.webp" width="1440" alt="The everyday page: Forms at the left with Order open under Sales; one bar with the title Order, the views All records, Online orders, which is shown, and her own Placed orders, Search, As text, Display and New record; under it the chip Group is Online with Clear filter, and the grid of the six online orders, newest first, order 10422 of Muster AG marked as open, with Rows 1–6 and Download CSV at its foot; and beside it order 10422, headed by its tabs, Order 10422 and Delivery, with Duplicate and Close at the end of their row, and its form on white paper.">

*The same workspace as the everyday page, which each person may choose, and which the live demo opens on: one bar with the form's views, Search, As text, Display and New record; under it the orders on “Online orders” and the open order beside them, headed by its tabs, filling the window; and at the list's foot its line, “Rows 1–6.”, and Download CSV. What is open and typed is the classic page's too, and stays when the page is changed ([0210](../decisions/0210-the-host-page-has-an-everyday-frame-over-the-same-workspace-and-each-person-chooses.md)).*

<img src="../images/readme/host-loaded.webp" width="1425" alt="The host page's workspace: Forms naming pg-order, the Records grid with the order 9007199254740993 open, and below it the record, loaded “into both forms.”: the same order form twice, React and Angular, each showing customer “Muster AG”, id 9007199254740993 and amount 99999999999999.9999.">

*`pg-order` as the getting-started guide publishes it, generated from `sales.order` on PostgreSQL as the order form's own account, with the fixture's edge-case order open under both renderers, `@formancy/react` and `@formancy/angular`, drawn from one definition ([0047](../decisions/0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md)). Its id, “9007199254740993”, is 2^53+1, which a JavaScript number reads back as …992, and its amount, “99999999999999.9999”, is the largest `numeric(18,4)` holds. Both panes show both digit for digit, because exact values travel as strings ([0008](../decisions/0008-exact-values-travel-as-strings.md)).*

<img src="../images/readme/host-typeahead.webp" width="581" alt="The React pane of a new order with er typed into Customer and a list offering Muster AG alone.">

*The customer field is the published lookup, which the generator draws as a typeahead because its label can be searched ([0066](../decisions/0066-a-lookup-a-person-can-search-is-generated-as-a-typeahead.md)). As clara, a clerk of tenant 1, types, the server answers as her with the rows she may choose: “Muster AG”, and not tenant 2's Other Tenant GmbH, which matches too and has the same customer number. Each option travels under a token that is a reference, not a permission ([0012](../decisions/0012-a-lookup-token-is-a-reference-not-a-permission.md)).*

<img src="../images/readme/host-stale.webp" width="1165" alt="The order form twice: the React pane says “Saved.”; the Angular pane shows a notice “Not saved”, that the record changed since it was read, that the changes are still in the form, and a button “Load the saved record”.">

*Two drafts of one record. React saved first; Angular's save, made against the version it read, is refused as stale instead of overwriting it: “Your changes are still in the form.”, with a button to “Load the saved record” ([0015](../decisions/0015-a-record-operation-is-one-guarded-statement.md)).*

<details>
<summary>More: A refused choice, A save whose answer was lost, Leaving unsaved work, Deleting a record, A save after the table changed, Another tenant's record</summary>

<img src="../images/readme/host-refused.webp" width="581" alt="The React pane of a new order with an error summary “There is 1 problem to fix” and, under Customer, the refusal.">

*A customer chosen from the list and deleted by somebody else before Save; the capture script inserts and deletes it through the database's owner. The server checks the choice again when the order is saved and refuses it on the field: “This is not one of the options this form offers.”*

<img src="../images/readme/host-unknown.webp" width="581" alt="The React pane with a notice “It may have been saved”, the sentence that the answer was lost between this page and the data server, and a button “Check whether it was saved”.">

*A save whose answer was lost after the server stored it: the capture script lets the server store it and then tells the page the connection was reset. The page cannot know whether it was saved, so it says so, offers to check, and holds the save; the page sends nothing again ([0031](../decisions/0031-an-answer-lost-after-a-write-is-unknown.md)).*

<img src="../images/readme/host-unsaved.webp" width="1165" alt="A notice “Unsaved changes”: starting a new record closes the React form of order 9007199254740993, which holds “a save that may have been stored, not yet checked.”, with the buttons Keep editing and Discard and continue.">

*The save whose answer was lost, above, is work a person could lose: New record would drop the form that holds it, so the workspace asks first. It names what was asked for and what each form holds, and waits: “Keep editing” changes nothing and gives the keyboard back, “Discard and continue” carries the request out. Every way of leaving a form asks the same -- another row, Load, another form, Back, Sign out, a child row and hiding a renderer ([0047](../decisions/0047-a-hosts-workspace-lists-opens-and-edits-records-in-linked-grids.md)).*

<img src="../images/readme/host-delete.webp" width="1165" alt="A Records grid scrolled to its last column, Delete, with one order of Muster AG and its Delete button, and under the grid a confirmation “Delete Order 9007199254740993?” saying that it is removed from the database for everyone who can see it, that other records that refer to it are deleted with it, and the buttons Keep it and Delete it.">

*`pg-order-delete`, the getting-started job's second order form, which the capture script publishes as the job does: it grants clerks delete and names each foreign key a delete of an order acts through ([0051](../decisions/0051-a-delete-reaches-other-tables-only-through-foreign-keys-the-policy-names.md)). Each row of its grid has a Delete, a real button named for its record and reached by the arrow keys. Pressed, it asks in place, under the grid, with no overlay: the question names the record, and what the delete also does is said in the server's terms -- “Other records that refer to it are deleted with it.” -- never which tables or how many. “Keep it” comes first, so the keyboard is never put on the button that deletes ([0053](../decisions/0053-a-host-deletes-a-record-from-its-detail-or-its-row-after-a-confirmation-in-place.md)).*

<img src="../images/readme/host-drift.webp" width="581" alt="The React pane with a notice “Not saved” saying that the database changed since this form was published, in a way this form cannot save safely, that nothing was saved and that an administrator must review the form, above the loaded order with the notes clara typed still in it.">

*After clara loaded the record, the capture script narrowed `status` from `varchar(20)` to `varchar(8)` through the database's owner, which drift review says stops create and update. Her save, which changes only the notes, is refused by the server in a sentence that names no column: “Nothing was saved; an administrator must review the form.” What she typed stays in the form, and the row is as it was ([0041](../decisions/0041-the-runtime-refuses-what-drift-blocks.md)).*

<img src="../images/readme/host-other-tenant.webp" width="1165" alt="otto's Records grid saying “No records.”, and below it no record open, the record token k1:9007199254740993 under Open by record token and an alert “No such record.”.">

*otto, a clerk of tenant 2, may read records with this form, and his grid says “No records.”: tenant 1's orders are not listed for him. With tenant 1's record token he is told “No such record.”, the answer a token that names no record gets, so the page learns nothing about another tenant's orders ([0022](../decisions/0022-the-runtime-plane-asks-the-policy-every-time.md)).*

</details>

<img src="../images/readme/host-drill-down.webp" width="1165" alt="The host page in Drill down: under the order form's heading and Layout, the trail Records, Order 10422, Delivery Express, then Parcel Carton 1 of 2, the level shown; below it Parcel 101, opened, its form drawn by React with Delivery Express, Label Carton 1 of 2 and Id 101, each disabled.">

*Drill down, one level at a time: from the orders, clara opened order 10422, then its Express delivery from the order's Delivery tab, then that delivery's first parcel from its Parcel tab. The trail above says where she is, each level above a button back to it, and names a record by its first required text -- “Delivery Express” by its carrier, “Parcel Carton 1 of 2” by its label -- or else by its key, as “Order 10422” ([0090](../decisions/0090-a-hosts-workspace-can-drill-down-one-level-at-a-time-with-a-trail-back.md), [0142](../decisions/0142-a-records-child-forms-are-tabs-beside-it.md)). The heading above the trail, with its Read, Create and Update, stays the order form's, where the trail starts. `pg-parcel`, the parcels' form, keeps a parcel to the tenant of its delivery and grants no write, so its fields are drawn disabled ([0043](../decisions/0043-a-child-forms-rows-are-reached-only-through-a-parent-its-policy-admits.md), [0117](../decisions/0117-a-form-names-what-each-write-accepts-and-a-host-page-sends-nothing-none-accepts.md)); the paper still draws Save under them, and Label still counts the characters left, both [filed](../images/README.md). The parcels are invented, and the capture script inserts them through the database's owner, as it does the orders.*

<details>
<summary>More: Your own view, Columns</summary>

<img src="../images/readme/host-views.webp" width="1165" alt="The Records panel of the order form: the row of views, All records, Online orders and her view Placed orders, the last pressed, with Remove your view beside it and the line that her view was saved; the hint that a column is filtered by its funnel, As text beside it, the chip Status is placed and Clear filter; and the grid, Rows 1–3, the placed orders 10422 of Muster AG, marked as the record open below, 10421 of Beispiel Logistik KG and 10420 of Café Entwurf GmbH, newest first.">

*Over Online orders, the view an administrator named, clara cleared the view's own condition and chose *placed* from the funnel in the Status column's header, which is filled while the column is filtered; its chip says so above the grid, and the order stayed the view's, newest first ([0105](../decisions/0105-a-forms-list-offers-views-its-administrator-named.md), [0205](../decisions/0205-a-column-is-filtered-from-a-funnel-in-its-header-and-the-typed-line-is-behind-as-text.md)). That made the filter and the sort her own, and she kept them as a view of hers, “Placed orders”, which the row of views now shows pressed, with “Remove your view” beside it ([0196](../decisions/0196-a-grids-views-are-a-row-of-buttons-and-a-press-shows-one.md)); order 10422 is marked as the record open below the grid, out of the picture, where the workspace left it. The server keeps it for her alone and offers it in every grid of the form, on any device she signs in from; this browser keeps none of it ([0126](../decisions/0126-a-person-keeps-their-own-list-views-on-the-server-for-themselves-alone.md)).*

<img src="../images/readme/host-columns.webp" width="518" alt="The Records grid's Columns panel: a Show box, Up, Down, a minus, a plus and Fit for each of Id, Customer, Order date, Status, Amount, Notes and Group, all shown, and for Created by and Approved by, not shown; Reset columns; and the line Customer is 237 pixels wide.">

*Columns, under Search and above the filter, lists the grid's columns: Show each or not, move it up or down, and make it narrower, wider or fit to its content, every one a press of a key. clara hid Created by and Approved by, the employees' numbers, and pressed Customer's plus once, which the panel's line says in pixels: “Customer is 237 pixels wide.” Her browser keeps the arrangement and the widths for the form, and the server keeps none of it ([0106](../decisions/0106-a-hosts-grid-keeps-its-columns-sort-and-view-in-the-viewers-browser.md), [0151](../decisions/0151-a-person-sets-a-grid-columns-width-and-the-browser-keeps-it.md)).*

</details>

<!-- end generated -->

Its suites run the real server against PostgreSQL and SQL Server through the
real drivers, with literal tokens and a `fetch` that goes through
`app.inject`. `pnpm test:browser` measures the page in Chromium, and with
`FORMANCY_BROWSERS=all` in Firefox and WebKit too, as CI's legs do, against
the real server on PostgreSQL, which needs Docker: the workspace in every
layout down to 320 pixels, Stacked's line moved by its keys and a pointer,
the grids' keyboard and colours, the record's
journey, a delete's confirmations and answers, an action's dialog,
confirmation and answers, the records chosen, an action over them and
their deletion, and a file downloaded, its bytes the server's.

The page has a second build, for the [live demo](live-demo.md):
`pnpm --filter @formancy/data-host build:demo` writes it to
`apps/host/dist-demo`. It is the same workspace, which asks the path it is
served from for the demo's people and signs a visitor in as one of them
where this build asks for a token, and reaches the runtime plane under that
path through data-client's `base`. This build leaves that branch out
([0070](../decisions/0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md)).
Both builds ask search engines to leave the page out, as the page's
source does; only the live demo's deploy drops that from the copy it
serves
([0177](../decisions/0177-the-examples-page-and-the-live-demo-ask-to-be-indexed-each-at-its-own-address-and-only-the-deploy-that-puts-it-there-says-so.md)).
