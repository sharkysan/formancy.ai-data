# Performance

What every request a host sends to the runtime plane costs: opening a form,
opening the customer lookup and searching it, resolving stored selections,
reading, creating and updating an order; and what a write the runtime
refuses because the form's table changed still asks the database. Measured
results, not promises
([0034](./decisions/0034-performance-is-measured-through-the-shipped-server-and-held-without-a-clock.md)).
All but a page of records, the menu of forms and a delete, which the
harness does not measure yet
([0044](./decisions/0044-a-forms-records-are-listed-a-page-at-a-time-under-its-read-policy.md)
names what measuring a page needs). The server measured has the lookup
limits
([0061](./decisions/0061-a-lookup-statement-stops-when-its-request-is-abandoned-or-its-deadline-passes.md)):
a lookup's signal and PostgreSQL's second client for lookups are in it,
and its deadline is set to the longest a timer holds, so no timed answer
was cut by one, and the default deadline is derived from these figures
([0063](./decisions/0063-the-default-lookup-deadline-is-outside-the-measured-product.md)).

The requests go through `@formancy/data-client` and real HTTP to the shipped
server, `packages/data-server/dist/main.mjs`, started as an operator starts it
and configured only through its environment, on PostgreSQL and on SQL Server.
The database behind it is the fixture's order schema with `sales.customer`
filled with generated customers, read through the order form's own
least-privilege account, which row-level security confines to one tenant.
Beside the figures are the database's size, the machine as its hypervisor
presents it, the network path and the date.

Everything between the two markers below is rendered from
[`docs/performance/results.json`](./performance/results.json) by
`@formancy/data-performance`; nothing in it is typed, and a test fails when it
differs from what the results render.

## What holds each claim

- **What a lookup reads and sends.** On both engines, against the sized table,
  in CI on every pull request:
  `packages/data-postgres/src/lookups-sized.integration.test.ts` and
  `packages/data-sqlserver/src/lookups-sized.integration.test.ts` read the plan
  of the statement the adapter actually sent. A lookup hands the server at most
  a page and one more row. With the tenant row filter the database reads that
  tenant's rows and no others, and every one of them for every search: no index
  serves a contains search or the order by name, on either engine. On a form
  with no tenant row filter it reads the whole table, a cost those tests pin.
  A resolve and the membership check read at most one row per key.
- **What stops a lookup.** On both engines, against a table its owner holds
  locked so a statement waits in the database
  ([0061](./decisions/0061-a-lookup-statement-stops-when-its-request-is-abandoned-or-its-deadline-passes.md)):
  each adapter's `lookups-limits.integration.test.ts` holds that an aborted
  search, resolve or membership check stops waiting before the lock goes;
  `packages/data-server/src/routes/runtime-lookup-limits.integration.test.ts`
  that a browser's abandoned search does the same over HTTP, that a search
  past the deadline is 503 `lookup-timeout` and a resolve 503 `unavailable`;
  and
  `packages/data-client/src/lookups.integration.test.ts` that a renderer's
  abort does. Every existing lookup suite passes a signal that never aborts
  and holds its answers, round trips and rows read unchanged.
- **The default lookup deadline.**
  `packages/data-performance/src/deadline.test.ts` fails when data-core's
  `DEFAULT_LOOKUP_DEADLINE_MS` is not the slowest lookup or resolve answer
  `results.json` holds, rounded up: after a re-measurement, until it
  follows. Which scenarios are lookups is the catalogue's `operation`, which
  the counting pass refuses a run to contradict. The harness's own server
  runs with the deadline at the longest a timer holds, so nothing it
  measures is cut.
- **How often each request asks the database.** Every measurement counts the
  database round trips of each request through a TCP hop
  (`packages/data-fixtures/src/tcp-hop.ts`) and refuses to run when the count
  differs from `packages/data-performance/src/catalogue.ts`. In CI,
  `packages/data-performance/src/harness.integration.test.ts` runs the whole
  harness briefly on both engines and checks every answer, every count and the
  audit reconciliation, never a time.
- **What a write drift review stops still sends.** On a form whose own table
  its owner changed after publishing, so that drift review stops both writes
  and still allows reading -- the shared `narrowed-decimal` case of
  `DRIFTING` in `@formancy/data-fixtures` -- a create and an update are
  answered 409 `drift`
  ([0041](./decisions/0041-the-runtime-refuses-what-drift-blocks.md)), and the
  same count holds them to the database round trips of the description they
  were decided over and nothing more. They are counted, never timed.
- **This page.** `scripts/performance-doc.test.mjs`, in `pnpm test:repo`, fails
  when the region below is not what `results.json` renders, and when the
  result does not validate as a published measurement: the publish protocol,
  a quiet check the run enforced with no other container running, every
  block and every refusal the catalogue names, its
  round trips equal to the pins it was measured against, each refusal
  answered as the catalogue says, every runtime request the harness sent
  an event in the server's audit trail, and a TCP hop that, undelayed, was
  within its own delay of the same request sent directly.
- **That the figures still describe the product.**
  `node scripts/performance-stale.mjs` compares the source files the
  measurement runs (found by following its imports), the installed runtime
  dependencies of the server and the client, and the build inputs with what
  `results.json` recorded, and names every difference. No workflow runs
  it: a release is not refused while it names one, nor is a pull request.
  [`RELEASING.md`](../RELEASING.md)'s step 2b runs it before a release,
  and a release cut without measuring again says in its changelog section
  that these figures are an earlier product's
  ([0084](./decisions/0084-a-release-does-not-wait-for-the-performance-figures-to-be-measured-again.md)).
  So the figures below may describe an earlier version than the one you
  run: *When and on what* names the commit they were measured at and the
  driver versions installed. `scripts/performance-stale.test.mjs` fails
  when a workflow runs the check, and when the command itself passes a
  product that changed.
- **In the release report.** Release gate 11 names this page as its
  evidence ([`docs/release/gates.json`](./release/gates.json)), so every
  report shows the gate as stated by it, with its last change, and never as
  passed in that run: a CI runner measures nothing here
  ([0035](./decisions/0035-a-release-report-is-derived-from-the-run-that-gated-it.md)).

No time is asserted anywhere in CI: its runners are shared, and a timing gate
there would be either too loose to mean anything or flaky.

## What the figures do not show

- **One machine**, the one the region names, as its hypervisor presents it.
  Host activity outside the VM cannot be observed when the hypervisor reports
  no steal; the calibration probe sees contention only on the CPU it ran on,
  and only in the idle gaps around each block. It slows under the run's own
  load too, so contention during a block's own load cannot be told apart from
  that load, and is not seen.
- **The database's CPU per request** is its container's CPU over a block,
  less what the container used per second in the idle gaps around it. Work
  the engine did on its own only while the block ran -- a checkpoint, an
  autovacuum of any table -- is still in it; the idle rate is printed beside
  it.
- **Loopback HTTP and no TLS**, between the client and the server and between
  the server and the databases, which are reached through Docker's published
  ports. Not the server's Alpine image, and not the composed stack's proxy.
- **The added-latency table covers one leg**, the server's to the database:
  it shows what holding every database answer adds, against the round trips
  counted. The browser's leg to the server, TLS, bandwidth and TCP's
  congestion window are not in it.
- **An added-latency difference is no finer than the machine's drift.** Each
  request's undelayed and delayed passes run one after the other, so what the
  machine drifted between them is in the difference. For some requests it
  moved between rounds by more than a tenth of the delay, which more samples
  a pass did not remove (0034, P14); the table prints the median of the
  rounds' differences, not their spread.
- **Warm caches and default settings**: both images as the suites run them,
  SQL Server's Developer edition, and PostgreSQL on musl, which orders text by
  code point. A glibc or ICU PostgreSQL compares by locale for every row a
  search reads, and is not measured.
- **One server process**, the order form, the writer's account, one page size.
  The customer table is loaded in key order, so an interleaved PostgreSQL heap
  is not measured; the order table grows only by the run's own writes.
- **Closed loop**: each request starts when one finishes, so a slow answer
  delays the next. No arrival rate is modelled, so tails under an arrival rate
  are not measured, and nothing past the drivers' pool size is.
- **A contains search grows with the rows the filter admits.** Two sizes are
  measured, the tenant and the whole table, not a curve. What ships bounds
  how long a search runs, not how much it reads
  ([0061](./decisions/0061-a-lookup-statement-stops-when-its-request-is-abandoned-or-its-deadline-passes.md)):
  the renderers abort a superseded search's request while it is in flight
  (`@formancy/react` 0.5.0, run 2026-10-14: a search 250 ms after the last
  key, so six keys 300 ms apart send six searches and abort five), and the
  server now stops the statement in the database; and every lookup
  statement stops at a deadline, `FORMANCY_DATA_LOOKUP_DEADLINE_MS`, by
  default the slowest timed lookup answer these figures hold. What does not ship:
  no trigram index (PostgreSQL's extension cannot be assumed, and SQL Server
  has none), no prefix mode, which would change what a search returns, and
  no minimum length, because the empty search a plain select sends reads as
  many rows as any other. A deployment past the measured size refuses
  searches at the deadline rather than serving them slowly.
- **Two driver behaviours double every statement's round trips**: mssql checks
  each pooled connection with `SELECT 1` before using it, and postgres.js has
  the server describe an unprepared statement before running it. The figures
  include both; changing either is a decision of its own.
- **The description of the form's table every record request reads**
  ([0041](./decisions/0041-the-runtime-refuses-what-drift-blocks.md)) is in
  the figures and is not separated from them: opening the form is that
  description, a create reads it before its membership check and insert, a
  read and an update carry it in the statement that reads the record, and
  every write holds the table to it in the statement that writes, or on SQL
  Server in the same batch. Counting shows
  the statements it adds; what the catalog walk inside each statement costs
  is in their time and cannot be told apart from the rest of it.
- **No page of records.** `POST /v1/forms/:id/records/list` came after the
  figures
  ([0044](./decisions/0044-a-forms-records-are-listed-a-page-at-a-time-under-its-read-policy.md)):
  what a page reads, its round trips and its time are not here, and no
  block of the harness sends one.
- **No export.** `POST /v1/forms/:id/records/export` came after the figures
  too
  ([0079](./decisions/0079-a-person-downloads-the-records-a-list-shows-them-as-one-csv-file-made-whole-or-not-at-all.md)):
  it is every page of a list, one statement a page, and one resolve a page
  per lookup field, so it costs what those pages cost, which is not
  measured either, and by how both engines run an offset each page reads
  every row before it. Its two bounds are not figures: 16 MiB is a memory
  budget, and 30 s is nginx's default read timeout less a SQL Server
  statement's overrun and a margin. No block of the harness sends one.
- **No menu of forms.** `GET /v1/forms` came after the figures too
  ([0045](./decisions/0045-the-runtime-plane-lists-the-forms-a-person-may-read-and-nothing-about-the-others.md)):
  it asks no database, and reads and validates every published form on
  every request, so its time grows with every form published; no block of
  the harness sends one. 0045 records one measurement in-process, outside
  the harness and its protocol: about 2 ms a published form.
- **PostgreSQL under READ COMMITTED only**, the fixture's default isolation.
  Under another, every read and write first locks the form's table in a
  transaction of its own (0041), which takes more round trips than the pins
  here; it is not measured.
- **The published version is read and checked on every request**
  ([0019](./decisions/0019-a-published-form-is-checked-every-time-it-is-read.md)):
  the fixed-costs table measures it at the fixture snapshot's size, which is
  printed beside it. How it grows with a larger snapshot is not measured.
- **A latency regression that changes neither the rows read nor the round
  trips** is found only by the next measurement.

## How to run it

On a quiet Linux machine with Docker, both database images already pulled and
no other container running:

```bash
pnpm performance
```

It builds, measures with the publish protocol, writes
`docs/performance/results.json` and renders this page. It refuses before
starting anything while another container runs, while a file it measures is
not committed, or while `packages/data-performance/src/protocol.ts` holds no
calibration tolerance, which `pnpm --filter @formancy/data-performance run
calibrate` measures on the quiet machine first. Raw samples and the server's
log stay in `packages/data-performance/runs/`, which git ignores.

`pnpm --filter @formancy/data-performance render` renders the page again from
`results.json`; `node scripts/performance-stale.mjs` says whether the figures
describe the current tree, and `--describe` prints what it compares.

## The figures

<!-- generated by packages/data-performance/src/render-cli.ts from docs/performance/results.json; do not edit -->
### When and on what

- **When:** from 2026-12-20T19:57:41.045Z to 2026-12-20T23:15:06.931Z, 11,846 s. Commit `242c980c689c`, product digest `eef6eedc9662`.
- **Machine:** Intel(R) Core(TM) i9-10900K CPU @ 3.70GHz; 20 vCPUs presented by the Microsoft hypervisor as 1 socket × 10 cores × 2 thread; the host's topology is not visible. Memory 15926.4 MiB (16,699,994,112 bytes). Ubuntu 24.04.1 LTS, kernel 5.15.167.4-microsoft-standard-WSL2, 100 clock ticks a second. The harness in cgroup `/init.scope`, `cpu.max` `not readable`. Database container limits: PostgreSQL none; SQL Server none.
- **Docker** 29.9.3 on Docker Desktop, storage driver overlay2, cgroup driver cgroupfs, 20 CPUs, 15926.4 MiB (16,699,994,112 bytes). **Node** v26.15.0.
- **Network:** the client sends HTTP/1.1, keep-alive, Node fetch to `127.0.0.1`, no TLS; HTTP_PROXY unset, HTTPS_PROXY unset, NO_PROXY unset, NODE_USE_ENV_PROXY unset. PostgreSQL at `localhost` (resolved in the order `127.0.0.1`), port 32780, with no docker-proxy process found for the port, no TLS; SQL Server at `localhost` (resolved in the order `127.0.0.1`), port 32781, with no docker-proxy process found for the port, no TLS. The added-latency block holds every database answer 5 ms in a TCP hop.
- **Server:** `packages/data-server/dist/main.mjs` under Node v26.15.0, configured by `FORMANCY_DATA_ADMIN_ROLES`, `FORMANCY_DATA_ATTRIBUTES`, `FORMANCY_DATA_AUDIENCE`, `FORMANCY_DATA_AUDIT_KEY`, `FORMANCY_DATA_CONNECTIONS`, `FORMANCY_DATA_IDENTITY_SECRET`, `FORMANCY_DATA_ISSUER`, `FORMANCY_DATA_LOOKUP_DEADLINE_MS`, `FORMANCY_DATA_RATE_LIMIT`, `FORMANCY_DATA_STORE_DIR`, `MS_WRITER_PASSWORD`, `NODE_ENV`, `PERF_AUDIT_KEY`, `PERF_HOST_SECRET`, `PG_WRITER_PASSWORD`, `PORT`; rate limit 10,000,000 a minute; logger on; audit on, records named by a keyed hash. Account: `formancy_writer` on PostgreSQL, `formancy_writer` on SQL Server.
- **Quiet check:** no other container running; load average 0.950; busiest second 0.429 vCPUs; steal not reported by this hypervisor; calibration baseline 10.0 ms; over 10 s.

| Engine | Image | Image id | Digests | Version | Text order | Settings |
| --- | --- | --- | --- | --- | --- | --- |
| PostgreSQL | `postgres:17-alpine` | `sha256:1bea307dfb3ee30541a7acf7de14b58bcd6948da98e5d31a04c627c4d35ec64b` | `postgres@sha256:18cfe3ef5e6815560c98237d6216d1e5119702fb0f3894c8785dd58b8bbe5d73` | PostgreSQL 17.11 on x86_64-pc-linux-musl, compiled by gcc (Alpine 15.2.0) 15.2.0, 64-bit | code-point order (musl) | shared_buffers 128MB, work_mem 4MB, max_parallel_workers_per_gather 2, max_worker_processes 8, jit on, pg_jit_available true, datcollate en_US.utf8, datctype en_US.utf8 |
| SQL Server | `mcr.microsoft.com/mssql/server:2022-latest` | `sha256:5b0916c7af8ca97ce9390be7e1182862d6fa90bff9f44f035dbe1626df140637` | `mcr.microsoft.com/mssql/server@sha256:4402d880dd4c34bfa7d8705e56a86cd6c88da80a1f6bbbe741f999e76264a090` | 16.0.4295.3 Developer Edition (64-bit) CU27 | the collation in Settings | cost threshold for parallelism 5, max degree of parallelism 0, max server memory (MB) 2147483647, database collation SQL_Latin1_General_CP1_CI_AS, physical_memory_kb 13046784 |

Drivers and server libraries as installed: `@fastify/rate-limit@11.2.0`, `@formancy/spec@0.15.0`, `fastify@5.12.8`, `jose@6.2.12`, `mssql@12.7.4`, `pino@10.4.0`, `postgres@3.4.9`, `tedious@20.3.7`, and 118 other packages in the server's and the client's runtime closure, each version in `results.json`.

### Database size

`sales.customer` holds the generator's `sales.customer sized 1` (digest `27bf9c5f740f`), loaded in 45.1 s on PostgreSQL and 18.0 s on SQL Server. The measured clerk is tenant 1.

| Engine | `sales.customer` rows | Customer data | Customer indexes | `sales.order` rows, start → end | Database, start → end |
| --- | --- | --- | --- | --- | --- |
| PostgreSQL | 1,000,002 (100,001 in tenant 1, 900,001 in tenant 2) | 72.7 MiB (76,234,752 bytes) | 21.4 MiB (22,487,040 bytes) | 1 → 12,954 | 105.5 MiB (110,638,771 bytes) → 107.0 MiB (112,178,867 bytes) |
| SQL Server | 1,000,002 (100,001 in tenant 1, 900,001 in tenant 2) | 86.7 MiB (90,865,664 bytes) | 0 bytes | 1 → 13,074 | 336.0 MiB (352,321,536 bytes) → 336.0 MiB (352,321,536 bytes) |

| Form | Version file | Its snapshot | Snapshot objects |
| --- | --- | --- | --- |
| `ms-order` | 56.4 KiB (57,794 bytes) | 21.2 KiB (21,667 bytes) | 9 |
| `pg-order` | 56.8 KiB (58,194 bytes) | 21.4 KiB (21,953 bytes) | 9 |

### How it was measured

- Protocol `publish`: 3 rounds, engine order alternating; in each, every block warms up with up to 100 requests or 5 s, whichever ends first, and at least 10, then takes up to 1,000 requests or 60 s, whichever ends first, and at least 100.
- Closed loop at 1 and 8 in flight: a request starts when one finishes, so a slow answer delays the next and no arrival rate is modelled.
- A sample is the time from the client call to its parsed answer. Percentiles p50, p90, p99 by nearest rank over every round's samples, printed only when at least ten samples sit at or above the rank, otherwise "n too small".
- Added latency: 5 ms on every database answer, through a TCP hop, one request at a time, 1,000 samples per pass, undelayed first. The difference is the median of the rounds' differences of p50s.
- In-process components: 200 warm-up and 2,000 samples each.
- Before each block's warm-up and after its timed window, an idle gap of 2,000 ms with nothing in flight. Calibration: a fixed CPU-bound workload every 500 ms on a worker thread, read only in the gaps, because it slows under the run's own load too; a block with a gap whose median ran past 2.41 times the quiet baseline is run again once, and a second miss refuses the run. Contention during a block's own load is not seen.
- Database CPU per request is the database container's CPU over the timed window less its CPU per second in the gaps times the window's seconds, over the requests; what the engine did on its own during the window alone is in it. None is printed for a request that makes no round trip.
- Disturbances, read by the database's owner between blocks: PostgreSQL's autovacuum and autoanalyze runs on any table of the database, SQL Server's recompilations and statistics updated on any user table.
- The default lookup deadline, 808 ms, is the slowest lookup or resolve answer in these figures: SQL Server, Search many customers match, 8 in flight.

### One request at a time: PostgreSQL

| Operation | Rows the database reads | Rows answered | Database round trips | n | p50 (ms) | p90 (ms) | p99 (ms) | max (ms) | p50 by round (ms) | Server CPU per request (ms) | Database CPU per request, idle rate taken off (ms) | Database CPU when idle (ms a second) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Health check | — | 0 | 0 | 3,000 | 0.633 | 0.951 | 3.04 | 17.1 | 0.529–0.745 | 0.457 | — | 145 |
| Open the form | — | 0 | 2 | 3,000 | 42.4 | 51.9 | 76.0 | 106 | 39.6–45.2 | 28.4 | 15.9 | 145 |
| Open the customer lookup | 100,001 | 50 | 2 | 3,000 | 37.7 | 45.3 | 63.6 | 86.2 | 36.2–40.6 | 5.43 | 95.9 | 139 |
| Search many customers match | 100,001 | 50 | 2 | 3,000 | 46.4 | 61.2 | 78.0 | 99.7 | 43.7–48.5 | 5.62 | 124 | 142 |
| Search one customer matches | 100,001 | 1 | 2 | 3,000 | 51.8 | 62.7 | 81.7 | 106 | 49.3–53.4 | 4.60 | 139 | 156 |
| Search no customer matches | 100,001 | 0 | 2 | 3,000 | 43.7 | 50.4 | 61.4 | 71.8 | 42.0–45.2 | 4.26 | 113 | 151 |
| Open the customer lookup (no tenant row filter) | 1,000,002 | 50 | 2 | 1,635 | 107 | 125 | 182 | 225 | 102–116 | 5.35 | 308 | 151 |
| Search many customers match (no tenant row filter) | 1,000,002 | 50 | 2 | 1,441 | 121 | 146 | 200 | 240 | 116–126 | 5.75 | 353 | 138 |
| Search one customer matches (no tenant row filter) | 1,000,002 | 1 | 2 | 1,370 | 126 | 153 | 207 | 269 | 123–131 | 5.00 | 374 | 140 |
| Search no customer matches (no tenant row filter) | 1,000,002 | 0 | 2 | 1,355 | 122 | 176 | 257 | 343 | 120–126 | 5.01 | 378 | 141 |
| Resolve one stored customer | at most 1 | 1 | 2 | 3,000 | 5.55 | 7.26 | 10.1 | 25.5 | 4.82–6.79 | 4.38 | 0.626 | 157 |
| Resolve the most one request may ask | at most 100 | 100 | 2 | 3,000 | 8.32 | 10.6 | 12.9 | 17.8 | 7.54–9.93 | 5.81 | 2.58 | 149 |
| Read an order | — | 1 | 2 | 3,000 | 21.6 | 27.0 | 34.8 | 43.5 | 20.5–23.5 | 4.88 | 16.8 | 152 |
| Create an order | — | 1 | 6 | 3,000 | 55.2 | 69.3 | 97.6 | 302 | 53.4–58.4 | 30.2 | 27.1 | 146 |
| Update an order | — | 1 | 4 | 3,000 | 32.7 | 39.5 | 56.4 | 70.8 | 31.9–34.4 | 6.76 | 26.2 | 138 |

### One request at a time: SQL Server

| Operation | Rows the database reads | Rows answered | Database round trips | n | p50 (ms) | p90 (ms) | p99 (ms) | max (ms) | p50 by round (ms) | Server CPU per request (ms) | Database CPU per request, idle rate taken off (ms) | Database CPU when idle (ms a second) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Health check | — | 0 | 0 | 3,000 | 0.593 | 0.779 | 1.30 | 22.8 | 0.565–0.661 | 0.403 | — | 21.8 |
| Open the form | — | 0 | 2 | 3,000 | 32.7 | 41.8 | 60.3 | 77.3 | 30.7–34.4 | 30.9 | 4.44 | 20.0 |
| Open the customer lookup | 100,001 | 50 | 2 | 3,000 | 56.5 | 65.8 | 85.6 | 117 | 56.0–57.3 | 7.18 | 528 | 21.4 |
| Search many customers match | 100,001 | 50 | 2 | 3,000 | 51.0 | 58.5 | 70.3 | 98.1 | 50.5–51.8 | 6.65 | 459 | 20.0 |
| Search one customer matches | 100,001 | 1 | 2 | 3,000 | 40.5 | 50.7 | 72.6 | 91.8 | 39.6–42.3 | 6.28 | 416 | 19.2 |
| Search no customer matches | 100,001 | 0 | 2 | 3,000 | 39.8 | 45.3 | 52.9 | 64.9 | 39.1–40.2 | 5.87 | 402 | 17.9 |
| Open the customer lookup (no tenant row filter) | 1,000,002 | 50 | 2 | 1,936 | 89.2 | 102 | 169 | 220 | 89.1–89.6 | 6.88 | 530 | 19.0 |
| Search many customers match (no tenant row filter) | 1,000,002 | 50 | 2 | 2,272 | 76.9 | 86.6 | 127 | 167 | 76.0–78.6 | 6.47 | 478 | 17.1 |
| Search one customer matches (no tenant row filter) | 1,000,002 | 1 | 2 | 2,574 | 68.6 | 75.7 | 101 | 123 | 68.2–68.7 | 6.05 | 440 | 17.7 |
| Search no customer matches (no tenant row filter) | 1,000,002 | 0 | 2 | 2,584 | 68.4 | 75.9 | 99.4 | 126 | 67.5–68.8 | 6.18 | 440 | 16.9 |
| Resolve one stored customer | at most 1 | 1 | 2 | 3,000 | 6.22 | 7.56 | 9.47 | 26.2 | 6.05–6.35 | 5.12 | 1.12 | 17.7 |
| Resolve the most one request may ask | at most 100 | 100 | 2 | 3,000 | 9.09 | 10.9 | 14.1 | 24.3 | 8.36–9.68 | 7.49 | 3.13 | 17.0 |
| Read an order | — | 1 | 2 | 3,000 | 9.32 | 11.1 | 12.9 | 20.3 | 8.84–9.54 | 5.52 | 4.06 | 16.6 |
| Create an order | — | 1 | 6 | 3,000 | 45.5 | 54.9 | 74.6 | 107 | 44.7–47.6 | 34.6 | 14.1 | 16.3 |
| Update an order | — | 1 | 4 | 3,000 | 22.5 | 25.6 | 29.9 | 116 | 22.2–22.6 | 9.48 | 12.7 | 17.7 |

### 8 in flight: PostgreSQL

| Operation | n | Requests per second | p50 (ms) | p90 (ms) | p99 (ms) | max (ms) | Server CPU per request (ms) | Database CPU per request, idle rate taken off (ms) | Database CPU when idle (ms a second) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Health check | 3,000 | 2,881 | 2.53 | 3.45 | 9.70 | 12.2 | 0.203 | — | 142 |
| Open the form | 3,000 | 38.3 | 193 | 261 | 407 | 461 | 31.5 | 19.1 | 137 |
| Open the customer lookup | 3,000 | 85.3 | 79.9 | 143 | 188 | 311 | 6.60 | 144 | 150 |
| Search many customers match | 3,000 | 63.0 | 106 | 200 | 304 | 492 | 6.79 | 206 | 147 |
| Search one customer matches | 3,000 | 58.1 | 112 | 227 | 293 | 494 | 5.54 | 229 | 163 |
| Search no customer matches | 3,000 | 69.6 | 93.7 | 178 | 317 | 472 | 5.51 | 187 | 146 |
| Resolve one stored customer | 3,000 | 377 | 20.8 | 25.7 | 31.6 | 38.1 | 2.90 | 0.592 | 140 |
| Resolve the most one request may ask | 3,000 | 267 | 29.2 | 36.0 | 47.1 | 52.8 | 4.55 | 2.71 | 143 |
| Read an order | 3,000 | 204 | 36.1 | 54.5 | 73.2 | 107 | 5.19 | 21.9 | 156 |
| Create an order | 3,000 | 40.0 | 197 | 224 | 261 | 302 | 30.2 | 28.6 | 151 |
| Update an order | 3,000 | 133 | 51.4 | 91.8 | 128 | 189 | 7.07 | 36.4 | 147 |

### 8 in flight: SQL Server

| Operation | n | Requests per second | p50 (ms) | p90 (ms) | p99 (ms) | max (ms) | Server CPU per request (ms) | Database CPU per request, idle rate taken off (ms) | Database CPU when idle (ms a second) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Health check | 3,000 | 3,071 | 2.27 | 3.32 | 10.8 | 12.9 | 0.233 | — | 17.9 |
| Open the form | 3,000 | 36.5 | 205 | 267 | 414 | 530 | 33.8 | 4.44 | 25.6 |
| Open the customer lookup | 3,000 | 22.9 | 342 | 448 | 575 | 713 | 9.76 | 588 | 18.3 |
| Search many customers match | 3,000 | 24.5 | 310 | 436 | 587 | 807 | 9.61 | 541 | 19.4 |
| Search one customer matches | 3,000 | 31.7 | 247 | 345 | 468 | 692 | 8.10 | 433 | 18.2 |
| Search no customer matches | 3,000 | 30.7 | 250 | 365 | 498 | 791 | 8.42 | 446 | 17.1 |
| Resolve one stored customer | 3,000 | 311 | 25.2 | 30.8 | 38.0 | 48.6 | 3.70 | 0.988 | 16.3 |
| Resolve the most one request may ask | 3,000 | 201 | 38.5 | 48.0 | 61.7 | 77.1 | 6.62 | 3.10 | 16.8 |
| Read an order | 3,000 | 255 | 30.6 | 37.4 | 49.0 | 62.8 | 4.61 | 4.31 | 16.9 |
| Create an order | 3,000 | 35.6 | 217 | 261 | 363 | 509 | 35.2 | 15.3 | 19.5 |
| Update an order | 3,000 | 153 | 51.3 | 64.3 | 79.3 | 121 | 7.87 | 14.3 | 19.8 |

### Added database latency: PostgreSQL

| Operation | Database round trips | p50 direct (ms) | p50 through the hop, undelayed (ms) | p50 with 5 ms per answer (ms) | Difference (ms) | 5 ms × round trips | Ratio |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Health check | 0 | 0.633 | 0.580 | 0.556 | -0.0289 | 0 | — |
| Open the form | 2 | 42.4 | 40.0 | 51.4 | 12.0 | 10.0 | 1.20 |
| Open the customer lookup | 2 | 37.7 | 38.4 | 49.0 | 9.04 | 10.0 | 0.904 |
| Search many customers match | 2 | 46.4 | 49.2 | 59.8 | 12.0 | 10.0 | 1.20 |
| Search one customer matches | 2 | 51.8 | 53.2 | 66.5 | 10.0 | 10.0 | 1.00 |
| Search no customer matches | 2 | 43.7 | 42.7 | 54.3 | 9.90 | 10.0 | 0.990 |
| Resolve one stored customer | 2 | 5.55 | 5.17 | 16.0 | 10.9 | 10.0 | 1.09 |
| Resolve the most one request may ask | 2 | 8.32 | 8.19 | 18.9 | 10.8 | 10.0 | 1.08 |
| Read an order | 2 | 21.6 | 20.9 | 30.6 | 11.2 | 10.0 | 1.12 |
| Create an order | 6 | 55.2 | 56.3 | 90.6 | 32.9 | 30.0 | 1.10 |
| Update an order | 4 | 32.7 | 34.3 | 55.8 | 21.2 | 20.0 | 1.06 |

### Added database latency: SQL Server

| Operation | Database round trips | p50 direct (ms) | p50 through the hop, undelayed (ms) | p50 with 5 ms per answer (ms) | Difference (ms) | 5 ms × round trips | Ratio |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Health check | 0 | 0.593 | 0.588 | 0.593 | 0.0125 | 0 | — |
| Open the form | 2 | 32.7 | 30.6 | 41.7 | 10.9 | 10.0 | 1.09 |
| Open the customer lookup | 2 | 56.5 | 54.2 | 65.8 | 11.5 | 10.0 | 1.15 |
| Search many customers match | 2 | 51.0 | 52.7 | 62.2 | 9.42 | 10.0 | 0.942 |
| Search one customer matches | 2 | 40.5 | 43.2 | 52.0 | 8.85 | 10.0 | 0.885 |
| Search no customer matches | 2 | 39.8 | 40.6 | 51.0 | 10.0 | 10.0 | 1.00 |
| Resolve one stored customer | 2 | 6.22 | 6.33 | 17.3 | 11.1 | 10.0 | 1.11 |
| Resolve the most one request may ask | 2 | 9.09 | 9.19 | 20.7 | 11.0 | 10.0 | 1.10 |
| Read an order | 2 | 9.32 | 10.3 | 21.0 | 10.8 | 10.0 | 1.08 |
| Create an order | 6 | 45.5 | 46.9 | 82.9 | 36.0 | 30.0 | 1.20 |
| Update an order | 4 | 22.5 | 24.7 | 44.9 | 20.3 | 20.0 | 1.01 |

### Refused, counted and never timed

Each counted once through the hop after one request to warm it, its answer checked; a refusal is not timed.

| Operation | Answer | Database round trips, PostgreSQL | Database round trips, SQL Server |
| --- | --- | --- | --- |
| Create, on a form whose table narrowed after it was published | 409 `drift` | 2 | 2 |
| Update, on a form whose table narrowed after it was published | 409 `drift` | 2 | 2 |

### Fixed costs

| Component | n | p50 (ms) | p90 (ms) | p99 (ms) | max (ms) | Beside it |
| --- | --- | --- | --- | --- | --- | --- |
| Verify a host token | 2,000 | 0.162 | 0.242 | 0.381 | 1.25 |  |
| Read and check the published version, `pg-order` | 2,000 | 1.61 | 2.30 | 3.01 | 9.12 | a 56.8 KiB (58,194 bytes) version, its snapshot 21.4 KiB (21,953 bytes) in 9 objects |
| Read and check the published version, `ms-order` | 2,000 | 1.50 | 2.22 | 2.82 | 3.57 | a 56.4 KiB (57,794 bytes) version, its snapshot 21.2 KiB (21,667 bytes) in 9 objects |
| `GET /health` over loopback, PostgreSQL rounds | 3,000 | 0.633 | 0.951 | 3.04 | 17.1 | as in the one-at-a-time table |
| `GET /health` over loopback, SQL Server rounds | 3,000 | 0.593 | 0.779 | 1.30 | 22.8 | as in the one-at-a-time table |
| One parameterised select as the writer, PostgreSQL | 2,000 | 0.731 | 0.850 | 0.983 | 2.04 | 2 round trips: 0.366 ms each at p50 |
| One parameterised select as the writer, SQL Server | 2,000 | 1.48 | 1.77 | 2.17 | 8.16 | 2 round trips: 0.742 ms each at p50 |

### The run

| Engine | Block | Machine busy, mean (%) | Steal, most (%) | Generator lag p99, worst (ms) | Calibration, worst idle gap against the baseline | Repeated | Disturbances | Reconnects |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PostgreSQL | 1 in flight | 12.8 | not reported | 5.84 | 1.60 | no | autovacuum 2, autoanalyze 4 | 0 |
| PostgreSQL | 8 in flight | 37.7 | not reported | 6.52 | 1.48 | no | autovacuum 0, autoanalyze 2 | 0 |
| PostgreSQL | added latency | 10.2 | not reported | 2.80 | 1.55 | no | autovacuum 3, autoanalyze 12 | 0 |
| SQL Server | 1 in flight | 26.4 | not reported | 4.01 | 1.44 | no | recompiles 0, statistics updated 0 | 0 |
| SQL Server | 8 in flight | 35.5 | not reported | 9.96 | 1.63 | no | recompiles 0, statistics updated 0 | 0 |
| SQL Server | added latency | 21.4 | not reported | 4.17 | 1.60 | no | recompiles 0, statistics updated 0 | 0 |

The server wrote 3.00 log lines per runtime request. Its log holds 279,530 runtime audit events for the 279,530 runtime requests the harness sent, equal by operation, form and status, and 20 administrator events for 20 requests. 52,402 creates and updates were sent, all through one server's write-id cache (0031); that is a count, not a claim about the cache's bound. The run's orders reference 100 customers on PostgreSQL and 100 customers on SQL Server: creates rotate through them, so no one customer's row is locked by every create.
<!-- end generated -->
