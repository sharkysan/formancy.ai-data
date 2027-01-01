# Live demo

The live demo: whom you sign in as, what you meet there, what it costs the
rightsholder, how it runs, and what tests it.

https://formancy.ai/data/demo/ is the product itself, live: the host page's
workspace over a data server and a PostgreSQL database of your own, main's,
started on Cloudflare when you sign in, with sample sales data. Its Worker
was created on 2026-10-19, as [the setup page](../setup.md) records, by the
steps in [REPO-METADATA.md](../../.github/REPO-METADATA.md#creating-the-live-demos-worker),
which also holds [its settings](../../.github/REPO-METADATA.md#the-live-demos-worker-on-cloudflare)
([0070](../decisions/0070-the-live-demo-runs-the-real-server-and-postgresql-in-a-cloudflare-container-of-each-visitors-own.md)).

You sign in as one of five people, each sentence the page shows derived
from what the forms' policies grant:
- **Clara**, order clerk of tenant 1: reads tenant 1's customers, orders,
  order lines and deliveries, and nothing of tenant 2's; adds customers;
  adds, changes and deletes orders and deliveries; adds and changes order
  lines.
- **Otto**, the same for tenant 2.
- **Vera**, auditor of tenant 1: reads, and changes nothing.
- **Nora**, bookkeeper of a building services firm in Switzerland, which has
  nothing to do with the tenants: reads all of the firm's records, and changes
  its orders and their lines.
- **Jonas**, the same for a firm in Germany.

Under them a line leads to
[the demo of Data and Report together](https://formancy.ai/report/demo/en/),
where an order becomes a printed invoice: another demo, on a server of its own
([0248](../decisions/0248-the-pages-carry-formancys-mark-and-the-demos-sign-in-is-as-wide-as-the-page.md)).

The demo is in German as well as in English: in your browser's language to
begin with, or in the one its link names,
`https://formancy.ai/data/demo/?lang=en`, and in the one you choose at the head of the sign-in card or over
Sign out. The forms carry their German in the version published, and what each
person may do is said in either from the same grants. The sample data stays as
it is, and what you search for is what is stored: `shipped`, where the list says
"geliefert"
([0244](../decisions/0244-the-live-demo-is-in-german-too-its-forms-by-their-presentation-and-its-people-from-the-grants.md)).

Each tenant has 120 customers and 420 orders, with their lines and
deliveries, generated from a fixed seed and dated back from a fixed day, so
every build holds the same rows (`apps/live-demo/src/data/`). The page is
the everyday one
([0210](../decisions/0210-the-host-page-has-an-everyday-frame-over-the-same-workspace-and-each-person-chooses.md)),
and the orders open on those to ship, the one that has waited longest first
([0212](../decisions/0212-the-live-demos-orders-open-on-those-to-ship.md)). Press
All records, search the orders and page through them, open
one with its lines and deliveries in tabs beside it, find a customer with
the typeahead, change an order, add one with a line and delete it again. A
placed order offers Mark as shipped under its status, which asks first since a
shipped one stays shipped, and Mark as draft, which one press does and Undo
takes back; a draft placed there is shipped without opening it again
([0213](../decisions/0213-a-records-next-step-is-a-button-under-its-state-and-asks-before-it-is-taken.md),
[0220](../decisions/0220-a-step-with-a-way-back-is-taken-at-once-and-the-form-follows-its-records-state.md)).
An order offers only active customers, while an older order of a customer
no longer active still names it and saves
([0192](../decisions/0192-the-live-demos-order-offers-only-active-customers.md)). As
Otto, tenant 1's orders are not there; as Vera, every write is refused. The
forms are what the generator made from the demo account's grants,
published when the image is built through the real administrator's plane:
the customer form offers no change or delete and the order line no
delete, for the reasons the generator's notes give.

**The firms.** Nora's firm fits and services heating, ventilation and plumbing
near Bern, and is invented like everything here. Five years of it are in a
schema of its own, some 107,000 rows: customers and their installations,
articles, quotations, orders with their lines, work reports, invoices, payments
and reminders. Its orders open on those to invoice. Its work reports say
more hours than some of those bill: right a quantity, press the step under the
order's state, and its invoice is there, at what its lines say, which nobody can
then change, and the month's turnover holds it
([0215](../decisions/0215-the-live-demo-has-a-building-services-firm-of-its-own-whose-sums-the-database-keeps.md)).
Jonas's is as large and does the same in and around Cologne, in euro, with 19 %
of value added tax, to the cent
([0222](../decisions/0222-a-german-firm-stands-beside-the-swiss-one-in-the-live-demo-of-the-same-tables-and-rules.md)).

**What you meet.**
- Your first sign-in waits while your server starts: 5.7 to 11.7 s through
  the Worker at the instance's share of a CPU on a workstation, over four
  runs on 2026-10-17, and not yet measured on Cloudflare.
- Everything you change is gone when your server stops, a little over 5
  minutes after your last request, an hour after it started at the latest
  ([0225](../decisions/0225-a-live-demo-server-ends-an-hour-after-it-started-in-use-or-not.md)),
  and on every deploy. Sign in again and the data is as generated.
- One cookie, `__Secure-formancy-data-demo`, holds a random name for your
  server and nothing else, and goes when the browser closes. Whoever holds
  it can sign in to your server: it is the only credential your changes
  have. Your token stays in the page's memory, as the host page always
  keeps it, and lasts an hour, as your server does: sign out and in again
  for another.
- At most 10 servers run at once, and three of them for one internet
  connection, which the demo knows by a code made of its address and kept
  with the server's place, never by the address itself
  ([0227](../decisions/0227-one-internet-connection-holds-three-of-the-live-demos-places-known-by-a-mark-and-not-by-its-address.md)). While
  every one is in use the sign-in page says so and when to expect the next,
  nobody new can sign in, and the page looks again by itself; whoever has a
  server keeps it, for its hour
  ([0221](../decisions/0221-the-live-demo-counts-its-places-says-when-none-is-free-and-keeps-an-idle-server-five-minutes.md)).
- PostgreSQL only. Cloudflare decrypts what you send, and holds what you
  type in your container until it stops: the data is synthetic, and what
  you type should be too. The sign-in page says so, in English and German:
  a name the sample makes up may still sound like a firm there is.

**What it costs the rightsholder.** Cloudflare's Workers Paid plan, and for
each running server its memory and disk, and its CPU while busy. The cap
bounds it; 0070 does the sums at the prices read, and names every other
cost.

**How it runs.** One Worker, `formancy-data-demo`, routed at `/data/demo/`
of formancy.ai and nowhere else, serves the host page's demo build as static
files and answers two things itself: the people and a sign-in, at
`/data/demo/session`, and the runtime plane's routes under
`/data/demo/v1/forms`, exactly those 0037's runtime door forwards and none
of the administrator's beside them, which it forwards to your server
through a Durable Object of yours.
Only a sign-in from the page starts a server: no link, crawler or form on
another site does. Each start makes a new key, so a token from before a
restart is refused. The image, `deploy/demo/Dockerfile`, is PostgreSQL 17
with the demo's data, and the data server built from the checkout beside
it, with the runtime plane alone; its disk is the image's on every start.
The page's Content-Security-Policy is the examples page's
([0258](../decisions/0258-the-host-page-and-the-live-demo-keep-style-src-self-because-ag-grid-loads-static-css.md)).
A sign-in without `Sec-Fetch-Site` starts nothing
([0260](../decisions/0260-a-live-demo-sign-in-without-sec-fetch-site-is-refused.md)).
The page asks search engines to index it at https://formancy.ai/data/demo/,
which it names as its canonical address, with a description of the demo
in place of the host page's: the deploy writes both into the copy it
stages and drops the host page's `noindex` from it. The host page's own
build, which the composed stack serves, still asks to be left out, and a
crawler starts no server
([0177](../decisions/0177-the-examples-page-and-the-live-demo-ask-to-be-indexed-each-at-its-own-address-and-only-the-deploy-that-puts-it-there-says-so.md)).

Cloudflare's Workers Builds deploys it from `main` on every push, with
`pnpm build` and `node scripts/live-demo.mjs`, as it deploys the examples
page; GitHub's workflows hold no Cloudflare token and never deploy. By
hand, `pnpm live-demo:deploy` deploys from a clean checkout of `main` with
Docker running, after the Wrangler login
[RELEASING.md](../../RELEASING.md#the-live-demo-on-formancyai) names, and
`node scripts/live-demo.mjs --dry-run`, after `pnpm build`, checks the
config and the build and uploads nothing.

`pnpm test:live-demo`, which needs Docker, builds the image and runs the
Worker's own code in front of it, over a stand-in for Cloudflare's runtime
whose containers are `docker run`s at the instance's share of a CPU and its
memory, and walks a visitor's journey over HTTP and then in Chromium; CI
runs it in a job of its own. `wrangler dev` is not the gate: it runs no
container on Windows, nor against Docker Desktop's kernel in WSL, so the
Worker's Durable Object code on Cloudflare is held by review until the
first deploy is read.
