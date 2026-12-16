-- The parity schema, PostgreSQL edition (0028).
--
-- What both adapters' parity suites run against: one row filter, one label
-- and one refusal per case in src/parity.ts, with the expected answer written
-- there once for both engines. sqlserver.parity.sql is the same schema in
-- T-SQL; read the two side by side.
--
-- Outside FIXTURE_SCOPE on purpose: discovery of `sales` never sees it, so
-- the studio's and the examples' captured snapshots do not change when this
-- file does. Owner-only: neither restricted principal is granted anything here.
--
-- tenant_item.tenant_code uses a case-insensitive ICU collation that is not
-- deterministic, the case where `tenant_code = $1` with an untyped parameter
-- let tenant `acme` read `ACME`'s rows (C3c). Its four named rows differ by
-- case, a trailing space and an accent; the 20,000 fillers are the size at
-- which the plans in C4 and C5 were read, so a filter that stops using the
-- primary key is seen to. A filler's code is `fill-<n>`, which fits
-- varchar(10) up to n = 20000. fixed_code is `AB` but for one row, `ab`,
-- which differs only by case: on SQL Server a char(n) compared under the
-- column's case-insensitive collation alone would admit it. The version
-- column guards an update (0015), so each filter case is run through one.

create schema parity;

create collation parity.ci (provider = icu, locale = 'und-u-ks-level2', deterministic = false);

create table parity.tenant_item (
  tenant_code varchar(10) collate parity.ci not null,
  item_no int not null,
  fixed_code char(3) not null,
  label varchar(50) not null,
  version int not null default 0,
  constraint pk_tenant_item primary key (tenant_code, item_no)
);
create index ix_tenant_item_fixed_code on parity.tenant_item (fixed_code);

insert into parity.tenant_item (tenant_code, item_no, fixed_code, label) values
  ('acme', 1, 'AB', 'Lower'),
  ('ACME', 2, 'ab', 'Upper'),
  ('acme ', 3, 'AB', 'Trailing'),
  ('Acmé', 4, 'AB', 'Accent');
insert into parity.tenant_item (tenant_code, item_no, fixed_code, label)
  select 'fill-' || n, n + 10, 'XY', 'Filler' from generate_series(1, 20000) as n;

-- The root a tenant_item lookup is generated from. The foreign key's columns
-- use the nondeterministic collation, which PostgreSQL 17 accepts (C4b).
create table parity.item_use (
  id int not null constraint pk_item_use primary key,
  tenant_code varchar(10) collate parity.ci not null,
  item_no int not null,
  constraint fk_item_use_item foreign key (tenant_code, item_no) references parity.tenant_item (tenant_code, item_no)
);

-- One row holding one value of every kind a label shows. src/parity.ts
-- names the label each must read as, on both engines. The floats are ones
-- whose text depends on the session: 0.1 + 0.2 needs 17 digits, and reads
-- 0.3 at extra_float_digits 0; the real 1234567.875 is 1234567.9 at its
-- shortest and 1.23457e+06 at extra_float_digits 0.
create table parity.display_kinds (
  id int not null constraint pk_display_kinds primary key,
  t varchar(20) not null,
  fixed char(5) not null,
  i bigint not null,
  d numeric(14, 2) not null,
  b boolean not null,
  f double precision not null,
  r real not null,
  dt date not null,
  tm time(3) not null,
  ts timestamptz(3) not null,
  tz timestamp(3) not null,
  u uuid not null
);
insert into parity.display_kinds values (
  1, 'Text', 'AB', 9007199254740993, 12.50, true, 0.1::float8 + 0.2::float8, 1234567.875, '2026-10-08', '10:34:56.789',
  '2026-10-08 10:34:56.789+02', '2026-10-08 10:34:56.789', 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'
);

create table parity.display_use (
  id int not null constraint pk_display_use primary key,
  kinds_id int not null constraint fk_display_use_kinds references parity.display_kinds (id)
);

-- A trigger's own errors: 'refuse' is the ordinary RAISE (P0001), 'odd' an
-- SQLSTATE no adapter recognises (38000, C11), and 'slow' sleeps a second,
-- for a statement timeout (57014, C11b). Each is raised before the row is
-- written, so nothing is.
create table parity.guarded (
  id int not null constraint pk_guarded primary key,
  note varchar(50) null,
  version int not null default 0
);
create function parity.guard() returns trigger language plpgsql as $$
begin
  if new.note = 'refuse' then
    raise exception 'guarded refuses this note';
  elsif new.note = 'odd' then
    raise exception using errcode = '38000', message = 'guarded found an odd note';
  elsif new.note = 'slow' then
    perform pg_catalog.pg_sleep(1);
  end if;
  return new;
end
$$;
create trigger tr_guarded before insert or update on parity.guarded for each row execute function parity.guard();

-- A write declined without an error: a BEFORE trigger that returns NULL.
create table parity.declined (
  id int not null constraint pk_declined primary key,
  note varchar(50) null
);
create function parity.decline() returns trigger language plpgsql as $$
begin
  return null;
end
$$;
create trigger tr_declined before insert on parity.declined for each row execute function parity.decline();

-- A generated column a write names: 428C9 (C8).
create table parity.generated (
  id int generated always as identity constraint pk_generated primary key,
  note varchar(50) null
);

-- A deadlock victim (C10): updating row 1 locks row 2, so a session that
-- holds row 2 and then asks for row 1 closes the cycle.
create table parity.contended (
  id int not null constraint pk_contended primary key,
  note varchar(50) null,
  version int not null default 0
);
insert into parity.contended (id, note) values (1, 'one'), (2, 'two');
create function parity.contend() returns trigger language plpgsql as $$
begin
  if new.id = 1 then
    perform 1 from parity.contended where id = 2 for update;
  end if;
  return new;
end
$$;
create trigger tr_contended before update on parity.contended for each row execute function parity.contend();

-- What a delete is held to (0050), one table per concern so no case's rows
-- or triggers reach another's. Every key but keyed's is numbered by the
-- database, so a version column proves a record there (0050) and the
-- generator offers delete; the suites insert the rows they delete.
-- removable is per tenant; removable_child refers to it with NO ACTION, a
-- line scoped through its parent's tenant; removable_restrict refers to it
-- with RESTRICT, which SQL Server spells NO ACTION; removable_self refers to
-- itself. keyed's key is typed, so a version column cannot tell a record
-- from one created again under its key: no delete is offered there, and the
-- suites characterise an update that lands on such a record.
create table parity.removable (
  id int generated always as identity constraint pk_removable primary key,
  tenant_id int not null,
  note varchar(50) null,
  version int not null default 1
);
create table parity.removable_child (
  id int generated always as identity constraint pk_removable_child primary key,
  removable_id int not null constraint fk_removable_child_removable references parity.removable (id),
  note varchar(50) null,
  version int not null default 1
);
create table parity.removable_restrict (
  id int generated always as identity constraint pk_removable_restrict primary key,
  removable_id int not null constraint fk_removable_restrict_removable references parity.removable (id) on delete restrict
);
create table parity.removable_self (
  id int generated always as identity constraint pk_removable_self primary key,
  parent_id int null constraint fk_removable_self_parent references parity.removable_self (id),
  version int not null default 1
);
create table parity.keyed (
  code varchar(10) not null constraint pk_keyed primary key,
  note varchar(50) null,
  version int not null default 1
);

-- What the database runs on a delete that the module does not see (0050):
-- a trigger's own error ('refuse'), a row a trigger inserts again
-- ('restore'), and a row it writes elsewhere ('log'), each by the deleted
-- row's note. removable_declined's trigger declines every delete without an
-- error, as declined's declines every insert; removable_ruled has a rule
-- that writes the log on a delete, which SQL Server has no counterpart of.
create table parity.removable_triggered (
  id int generated always as identity constraint pk_removable_triggered primary key,
  note varchar(50) null,
  version int not null default 1
);
create table parity.removable_log (
  id int not null,
  note varchar(50) null
);
create function parity.before_removal() returns trigger language plpgsql as $$
begin
  if old.note = 'refuse' then
    raise exception 'removable_triggered refuses this delete';
  end if;
  return old;
end
$$;
create trigger tr_removable_triggered_before before delete on parity.removable_triggered for each row execute function parity.before_removal();
create function parity.after_removal() returns trigger language plpgsql as $$
begin
  if old.note = 'restore' then
    insert into parity.removable_triggered (id, note, version) overriding system value values (old.id, old.note, old.version);
  elsif old.note = 'log' then
    insert into parity.removable_log (id, note) values (old.id, old.note);
  end if;
  return null;
end
$$;
create trigger tr_removable_triggered_after after delete on parity.removable_triggered for each row execute function parity.after_removal();
create table parity.removable_declined (
  id int generated always as identity constraint pk_removable_declined primary key,
  note varchar(50) null,
  version int not null default 1
);
create function parity.decline_removal() returns trigger language plpgsql as $$
begin
  return null;
end
$$;
create trigger tr_removable_declined before delete on parity.removable_declined for each row execute function parity.decline_removal();
create table parity.removable_ruled (
  id int generated always as identity constraint pk_removable_ruled primary key,
  note varchar(50) null,
  version int not null default 1
);
create rule removable_ruled_also as on delete to parity.removable_ruled do also insert into parity.removable_log (id, note) values (old.id, 'ruled');

-- What a delete reaches past its record (0051): a removable_parent's rows
-- take their removable_cascade rows with them, and those their
-- removable_grandchild rows, and a removable_null row keeps its place and
-- loses its reference. A policy names each key with its action before a
-- delete may act through it. Every key is numbered by the database, as
-- 0050's tables' are; removable_null's unique key over its reference is one
-- another key can follow, which a case adds and removes.
create table parity.removable_parent (
  id int generated always as identity constraint pk_removable_parent primary key,
  tenant_id int not null,
  note varchar(50) null,
  version int not null default 1
);
create table parity.removable_cascade (
  id int generated always as identity constraint pk_removable_cascade primary key,
  parent_id int not null constraint fk_removable_cascade_parent references parity.removable_parent (id) on delete cascade,
  note varchar(50) null,
  version int not null default 1
);
create table parity.removable_grandchild (
  id int generated always as identity constraint pk_removable_grandchild primary key,
  cascade_id int not null constraint fk_removable_grandchild_cascade references parity.removable_cascade (id) on delete cascade,
  note varchar(50) null
);
create table parity.removable_null (
  id int generated always as identity constraint pk_removable_null primary key,
  parent_id int null constraint fk_removable_null_parent references parity.removable_parent (id) on delete set null,
  note varchar(50) null,
  version int not null default 1,
  constraint uq_removable_null_parent unique (parent_id, id)
);

-- A party, and its company details (0109): a table whose key is its foreign
-- key onto the party's, so a party has at most one row of it, which a form
-- generated as a section of the party shows under it while its kind is
-- company. Both versioned by a column the module moves, so both update.
create table parity.party (
  id int generated always as identity constraint pk_party primary key,
  tenant_id int not null,
  name varchar(100) not null,
  kind varchar(20) not null,
  version int not null default 1
);
create table parity.party_company (
  party_id int not null constraint pk_party_company primary key constraint fk_party_company_party references parity.party (id),
  vat_no varchar(20) not null,
  version int not null default 1
);

-- A product's prices per tenant (0113): each version valid from valid_from
-- until, not including, valid_to, the open one NULL there. The key is the
-- chain's -- tenant and product -- and the start, so one product's prices
-- are one chain. Versioned by a column the module moves. price_declined is
-- the same, but a BEFORE INSERT trigger keeps a version noted 'next' from
-- being inserted, returning NULL, as declined's keeps every insert out:
-- the next version a change from a date would start.
create table parity.price (
  tenant_id int not null,
  product_no int not null,
  valid_from date not null,
  valid_to date null,
  amount numeric(18, 4) not null,
  note varchar(50) null,
  version int not null default 1,
  constraint pk_price primary key (tenant_id, product_no, valid_from)
);
create table parity.price_declined (
  tenant_id int not null,
  product_no int not null,
  valid_from date not null,
  valid_to date null,
  amount numeric(18, 4) not null,
  note varchar(50) null,
  version int not null default 1,
  constraint pk_price_declined primary key (tenant_id, product_no, valid_from)
);
create function parity.decline_next_price() returns trigger language plpgsql as $$
begin
  if new.note = 'next' then
    return null;
  end if;
  return new;
end
$$;
create trigger tr_price_declined before insert on parity.price_declined for each row execute function parity.decline_next_price();

-- What the server stamps (0153): who created a row, when and at which site,
-- who changed it last and when, and the day -- each filled by the server on
-- the writes an administrator names, never from the request. One column of
-- each temporal type a stamp takes: an instant (created_at), a wall clock
-- (changed_at), a day (changed_on), and logged_at, timestamp(3) here and
-- datetime on SQL Server, the one type the engines spell apart. noted_at is
-- stamped by nothing: its default is the engine's clock, which a stamp of
-- the same statement is compared with. created_by is NOT NULL with no
-- default, so a create the server did not stamp is refused by the database.
-- audited_price is price with a creator: the next version a change from a
-- date inserts is stamped as a create.
create table parity.audited (
  id int generated always as identity constraint pk_audited primary key,
  tenant_id int not null,
  note varchar(50) null,
  created_by varchar(40) not null,
  created_at timestamptz not null,
  created_in varchar(20) null,
  changed_by varchar(40) null,
  changed_at timestamp null,
  changed_on date null,
  logged_at timestamp(3) null,
  noted_at timestamptz not null default now(),
  version int not null default 1
);
create table parity.audited_price (
  tenant_id int not null,
  product_no int not null,
  valid_from date not null,
  valid_to date null,
  amount numeric(18, 4) not null,
  created_by varchar(40) not null,
  created_at timestamptz not null,
  version int not null default 1,
  constraint pk_audited_price primary key (tenant_id, product_no, valid_from)
);

-- A record and the rows saved with it (0155), for SAVE_PARITY: an order,
-- its key numbered by the database, with its lines and its marks; an
-- account, its key typed, with its entries. Every table is versioned by a
-- column the module moves, and every row's key is numbered by the
-- database, so a version proves a row and a delete is offered (0050); a
-- row's number is unique within its record. An order noted 'refused' is
-- refused by its own check, so a save can be refused at the record's step.
-- saved_line's quantity is held to zero or more, so a save can be refused
-- at any line, and its trigger keeps the order's total and moves the
-- order's version after the order's own step, as an application's own
-- trigger would. saved_mark's trigger waits, on a mark noted 'race', for a
-- shared hold on the application lock 155, which a suite holds exclusively
-- so that two saves are inside their transactions at once; sleeps 0.2 s
-- on a mark noted 'slow', so a save of several passes its deadline between
-- statements, and 2 s on one noted 'stuck', so one statement outlasts it;
-- and on a mark noted 'declined' raises a refusal worded for the person
-- (0156), P0001 by RAISE EXCEPTION. A mark's number is checked at COMMIT,
-- deferred, as SQL Server cannot: a save that numbers two marks alike is
-- refused by its COMMIT here (save-lost-answer.integration.test.ts). The
-- note columns are varchar, which SQL Server keeps in a code page, so a
-- text not stored as sent refuses a step there.
create table parity.saved_order (
  id int generated always as identity constraint pk_saved_order primary key,
  tenant_id int not null,
  note varchar(50) null constraint ck_saved_order_note check (note <> 'refused'),
  total int not null default 0,
  version int not null default 1
);
create table parity.saved_line (
  id int generated always as identity constraint pk_saved_line primary key,
  order_id int not null constraint fk_saved_line_order references parity.saved_order (id) on delete cascade,
  line_no int not null,
  quantity int not null constraint ck_saved_line_quantity check (quantity >= 0),
  note varchar(50) null,
  version int not null default 1,
  constraint uq_saved_line_no unique (order_id, line_no)
);
create function parity.total_saved_order() returns trigger language plpgsql as $$
declare
  saved int;
begin
  if tg_op = 'DELETE' then
    saved := old.order_id;
  else
    saved := new.order_id;
  end if;
  update parity.saved_order as o
    set total = (select coalesce(sum(l.quantity), 0) from parity.saved_line as l where l.order_id = o.id), version = o.version + 1
    where o.id = saved;
  return null;
end
$$;
create trigger tr_saved_line_total after insert or update or delete on parity.saved_line for each row execute function parity.total_saved_order();
create table parity.saved_mark (
  id int generated always as identity constraint pk_saved_mark primary key,
  order_id int not null constraint fk_saved_mark_order references parity.saved_order (id) on delete cascade,
  mark_no int not null,
  note varchar(50) null,
  version int not null default 1,
  constraint uq_saved_mark_no unique (order_id, mark_no) deferrable initially deferred
);
create function parity.hold_saved_mark() returns trigger language plpgsql as $$
begin
  if new.note = 'race' then
    perform pg_catalog.pg_advisory_xact_lock_shared(155);
  elsif new.note = 'slow' then
    perform pg_catalog.pg_sleep(0.2);
  elsif new.note = 'stuck' then
    perform pg_catalog.pg_sleep(2);
  elsif new.note = 'declined' then
    raise exception 'formancy: refused: This mark is not taken.';
  end if;
  return null;
end
$$;
create trigger tr_saved_mark after insert on parity.saved_mark for each row execute function parity.hold_saved_mark();
create table parity.saved_account (
  code varchar(20) not null constraint pk_saved_account primary key,
  tenant_id int not null,
  note varchar(50) null,
  version int not null default 1
);
create table parity.saved_entry (
  id int generated always as identity constraint pk_saved_entry primary key,
  account_code varchar(20) not null constraint fk_saved_entry_account references parity.saved_account (code),
  entry_no int not null,
  amount int not null,
  version int not null default 1,
  constraint uq_saved_entry_no unique (account_code, entry_no)
);

-- A lookup narrowed by a field of its record (0190): a visit's town is
-- offered among its region's towns. A region is keyed by a char(2) code
-- each of the three holds one letter of, so a narrowing's value 'N' is
-- compared with a stored 'N ' on both engines; East has no town. Tenant
-- 2's Norvik is in the north, which only the tenant's filter keeps from
-- tenant 1. The first visit's pair agrees, the second's does not -- a
-- town of the south in the north, as a row written before the narrowing
-- may hold -- and the third holds neither.
create table parity.region (
  code char(2) not null constraint pk_region primary key,
  name varchar(50) not null
);
create table parity.town (
  id int not null constraint pk_town primary key,
  tenant_id int not null,
  region_code char(2) not null constraint fk_town_region references parity.region (code),
  name varchar(50) not null
);
create table parity.visit (
  id int generated always as identity constraint pk_visit primary key,
  tenant_id int not null,
  region_code char(2) null constraint fk_visit_region references parity.region (code),
  town_id int null constraint fk_visit_town references parity.town (id),
  note varchar(50) null,
  version int not null default 1
);
insert into parity.region (code, name) values ('N', 'North'), ('S', 'South'), ('E', 'East');
insert into parity.town (id, tenant_id, region_code, name) values
  (1, 1, 'N', 'Northport'),
  (2, 1, 'N', 'Northfield'),
  (3, 1, 'S', 'Southby'),
  (4, 2, 'N', 'Norvik');
insert into parity.visit (tenant_id, region_code, town_id, note) values
  (1, 'N', 1, 'Agrees'),
  (1, 'N', 3, 'Disagrees'),
  (1, null, null, 'Neither');

analyze parity.tenant_item;
