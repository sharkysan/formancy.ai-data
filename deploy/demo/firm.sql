-- A building services firm of the live demo's (0215): a schema of the demo's
-- own beside the fixture's, which stays as every suite loads it. There are
-- two, a Swiss one and a German one (0222), of the same tables and the same
-- rules, written here once: this file is included by each firm's rows
-- (apps/live-demo/src/firm/render.ts), which name the schema, :firm, and what
-- firm-triggers.sql needs, its tax and its smallest coin. Loaded by
-- deploy/demo/build.sh in the transaction that loads the fixture too.
--
-- Every name below is without its schema, which the search path of this
-- transaction says, and which a function takes with it (from current).
-- pg_temp stands last in it, so that no temporary table is read in the place
-- of one of the firm's.
--
-- A small firm's whole trade: whom it works for and what stands at their
-- place, what it buys and sells, what it offered, did, billed and was paid.
-- Every name and number in it is invented (apps/live-demo/src/firm).
--
-- An order keeps the address it is billed to and the number, dates and
-- reference of its invoice, as a firm's books do: what was sent stays as it
-- was sent when the customer moves, and an invoice is one record to read.
--
-- The three turnover tables are kept by the trigger that writes an invoice. A
-- form over a view cannot be listed, since a view has no key to page by,
-- and a chart over the lines would read thousands of them.
create schema :"firm";
set local search_path = :"firm", pg_temp;

create table employee (
  id integer constraint pk_employee primary key,
  name varchar(80) not null,
  trade varchar(40) not null
);

create table customer (
  customer_no integer constraint pk_customer primary key,
  name varchar(120) not null,
  contact varchar(80),
  street varchar(80) not null,
  postcode varchar(10) not null,
  city varchar(60) not null,
  email varchar(120),
  payment_days integer not null default 30 constraint ck_customer_payment_days check (payment_days between 0 and 120),
  -- A business, not a person at home: a German one is sent an e-invoice.
  business boolean not null,
  active boolean not null default true,
  row_version integer not null default 1
);

create table installation (
  id integer constraint pk_installation primary key,
  customer_no integer not null constraint fk_installation_customer references customer,
  kind varchar(30) not null constraint ck_installation_kind check (kind in ('Heizung', 'Lüftung', 'Sanitär', 'Kälte')),
  model varchar(80) not null,
  installed_on date not null,
  next_service_on date
);
create index ix_installation_customer on installation (customer_no);

create table supplier (
  id integer constraint pk_supplier primary key,
  name varchar(80) not null,
  city varchar(60) not null
);

create table article_group (
  id integer constraint pk_article_group primary key,
  name varchar(60) not null
);

create table article (
  article_no varchar(12) constraint pk_article primary key,
  group_id integer not null constraint fk_article_group references article_group,
  supplier_id integer constraint fk_article_supplier references supplier,
  name varchar(120) not null,
  unit varchar(10) not null,
  price numeric(10, 2) not null constraint ck_article_price check (price >= 0),
  active boolean not null default true
);

create table quotation (
  id integer constraint pk_quotation primary key,
  customer_no integer not null constraint fk_quotation_customer references customer,
  quoted_on date not null,
  valid_until date,
  status varchar(20) not null constraint ck_quotation_status check (status in ('open', 'accepted', 'declined')),
  amount numeric(12, 2) not null
);
create index ix_quotation_customer on quotation (customer_no);

create table quotation_line (
  quotation_id integer not null constraint fk_quotation_line_quotation references quotation,
  line_no integer not null,
  article_no varchar(12) not null constraint fk_quotation_line_article references article,
  quantity numeric(10, 2) not null,
  unit_price numeric(10, 2) not null,
  constraint pk_quotation_line primary key (quotation_id, line_no)
);

create table work_order (
  id bigint generated always as identity constraint pk_work_order primary key,
  customer_no integer not null constraint fk_work_order_customer references customer,
  installation_id integer constraint fk_work_order_installation references installation,
  quotation_id integer constraint fk_work_order_quotation references quotation,
  ordered_on date not null,
  status varchar(20) not null constraint ck_work_order_status check (status in ('open', 'done', 'invoiced')),
  remark varchar(200),
  billing_name varchar(120) not null,
  billing_contact varchar(80),
  billing_street varchar(80) not null,
  billing_postcode varchar(10) not null,
  billing_city varchar(60) not null,
  billing_business boolean not null,
  -- The last day of its work, which an invoice says; none while it is open.
  performed_on date,
  -- Its invoice's number, which it has from the moment it is invoiced and not before: a number given to a draft is a gap in the books.
  invoice_no varchar(20) constraint uq_work_order_invoice_no unique,
  invoiced_on date not null,
  due_on date not null,
  reference varchar(27) not null,
  row_version integer not null default 1,
  constraint ck_work_order_due check (due_on >= invoiced_on),
  constraint ck_work_order_performed check ((status = 'open') = (performed_on is null))
);
create index ix_work_order_customer on work_order (customer_no);
create index ix_work_order_status on work_order (status, ordered_on);

create table work_order_line (
  order_id bigint not null constraint fk_work_order_line_order references work_order on delete cascade,
  line_no integer not null,
  article_no varchar(12) not null constraint fk_work_order_line_article references article,
  description varchar(120) not null,
  unit varchar(10) not null,
  quantity numeric(10, 2) not null constraint ck_work_order_line_quantity check (quantity > 0),
  unit_price numeric(10, 2) not null constraint ck_work_order_line_price check (unit_price >= 0),
  row_version integer not null default 1,
  -- What the line comes to, rounded here and nowhere else: the turnover, the invoice and whoever prints one read it.
  amount numeric(12, 2) not null generated always as (round(quantity * unit_price, 2)) stored,
  constraint pk_work_order_line primary key (order_id, line_no)
);

create table work_report (
  id integer constraint pk_work_report primary key,
  order_id bigint not null constraint fk_work_report_order references work_order on delete cascade,
  employee_id integer not null constraint fk_work_report_employee references employee,
  worked_on date not null,
  hours numeric(4, 2) not null constraint ck_work_report_hours check (hours > 0 and hours <= 12)
);
create index ix_work_report_order on work_report (order_id);

create table invoice (
  invoice_no varchar(20) constraint pk_invoice primary key,
  order_id bigint not null constraint uq_invoice_order unique constraint fk_invoice_order references work_order,
  customer_no integer not null constraint fk_invoice_customer references customer,
  invoiced_on date not null,
  due_on date not null,
  amount numeric(12, 2) not null,
  open_amount numeric(12, 2) not null constraint ck_invoice_open check (open_amount between 0 and amount)
);
create index ix_invoice_customer on invoice (customer_no);
create index ix_invoice_open on invoice (due_on) where open_amount > 0;

create table payment (
  id integer constraint pk_payment primary key,
  invoice_no varchar(20) not null constraint fk_payment_invoice references invoice,
  paid_on date not null,
  amount numeric(12, 2) not null constraint ck_payment_amount check (amount > 0)
);
create index ix_payment_invoice on payment (invoice_no);

create table reminder (
  id integer constraint pk_reminder primary key,
  invoice_no varchar(20) not null constraint fk_reminder_invoice references invoice,
  sent_on date not null,
  level integer not null constraint ck_reminder_level check (level between 1 and 3),
  fee numeric(6, 2) not null
);
create index ix_reminder_invoice on reminder (invoice_no);

-- A month as a chart names it under its bar, "Nov 26": to_char() would write
-- it by the server's language, and is not immutable for a column to rest on.
create function month_label(month date) returns varchar(8) immutable strict language sql as $$
  select (array['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'])[extract(month from month)::integer]
    || ' ' || lpad((extract(year from month)::integer % 100)::text, 2, '0')
$$;

-- The firm's business year, which ends with September: "2025/26".
create function business_year(month date) returns varchar(7) immutable strict language sql as $$
  select began::text || '/' || lpad(((began + 1) % 100)::text, 2, '0')
    from (select extract(year from month)::integer - case when extract(month from month) < 10 then 1 else 0 end) as year(began)
$$;

-- What the charts read, a row a month, a customer a year and a group a month.
create table turnover_month (
  month date constraint pk_turnover_month primary key,
  amount numeric(14, 2) not null,
  label varchar(8) not null generated always as (month_label(month)) stored,
  business_year varchar(7) not null generated always as (business_year(month)) stored
);
create table turnover_customer (
  year integer not null,
  customer_no integer not null constraint fk_turnover_customer_customer references customer,
  name varchar(120) not null,
  amount numeric(14, 2) not null,
  constraint pk_turnover_customer primary key (year, customer_no)
);
create table turnover_group (
  month date not null,
  group_id integer not null constraint fk_turnover_group_group references article_group,
  name varchar(60) not null,
  amount numeric(14, 2) not null,
  label varchar(8) not null generated always as (month_label(month)) stored,
  constraint pk_turnover_group primary key (month, group_id)
);

-- What there is to look around in: each table of the firm's as its people
-- call it, what it holds, and how many rows.
create table contents (
  place integer constraint pk_contents primary key,
  name varchar(40) not null,
  holds varchar(120) not null,
  row_count integer not null
);

-- What was billed stays as it was billed: its lines are the invoice's. The
-- order's row is held first, so that a line changed while its invoice is
-- written waits for it and is refused, or is waited for and counted; the
-- state is read after the wait. Raised as Data passes a refusal on to the
-- person, in these words (0156).
create function line_guarded() returns trigger language plpgsql set search_path from current as $$
begin
  perform from work_order where id in (old.order_id, new.order_id) order by id for share;
  if exists (select from work_order where id in (old.order_id, new.order_id) and status = 'invoiced') then
    raise exception 'formancy: refused: The order is invoiced: its lines are its invoice’s.';
  end if;
  return coalesce(new, old);
end $$;

-- An order somebody sets to done was done on the last day of its reports, or,
-- where nobody wrote one, today: the day it would be invoiced on. One taken
-- back to open is not done at all.
create function order_performed() returns trigger language plpgsql set search_path from current as $$
begin
  new.performed_on := case when new.status = 'done'
    then coalesce((select max(worked_on) from work_report where order_id = new.id), new.invoiced_on) end;
  return new;
end $$;

-- The next number after the last invoice's, given as the order is invoiced:
-- one after the other, so that two at the same moment get two.
create function order_numbered() returns trigger
language plpgsql security definer set search_path from current as $$
begin
  perform pg_advisory_xact_lock(215);
  select 'R-' || extract(year from new.invoiced_on)::text || '-' || lpad((coalesce(max(right(invoice_no, 5)::integer), 0) + 1)::text, 5, '0')
    into new.invoice_no from invoice;
  return new;
end $$;

-- An order set to invoiced has its invoice from then on, at what its lines
-- come to with the tax, to the firm's smallest coin, five Rappen or a cent,
-- the two its trigger is made with: apps/live-demo/src/firm/model.ts's
-- invoiceCents, which load.integration.test.ts holds this to. And what it
-- billed is turnover, without the tax, in the month of the invoice: work
-- nobody has billed is none. As the functions' owner, in a search path of its
-- own: whoever takes an order to its invoice may write neither.
create function order_invoiced() returns trigger
language plpgsql security definer set search_path from current as $$
declare
  tax constant numeric := tg_argv[0];
  coin constant integer := tg_argv[1];
  net numeric(14, 2);
  total numeric(12, 2);
  billed_in date := date_trunc('month', new.invoiced_on)::date;
begin
  select coalesce(sum(amount), 0) into net from work_order_line where order_id = new.id;
  total := floor(((net + round(net * tax, 2)) * 100 + coin / 2) / coin) * coin / 100;
  insert into invoice (invoice_no, order_id, customer_no, invoiced_on, due_on, amount, open_amount)
    values (new.invoice_no, new.id, new.customer_no, new.invoiced_on, new.due_on, total, total);
  insert into turnover_month (month, amount) values (billed_in, net)
    on conflict (month) do update set amount = turnover_month.amount + excluded.amount;
  insert into turnover_customer (year, customer_no, name, amount)
    select extract(year from new.invoiced_on)::integer, customer_no, name, net from customer where customer_no = new.customer_no
    on conflict (year, customer_no) do update set amount = turnover_customer.amount + excluded.amount;
  insert into turnover_group (month, group_id, name, amount)
    select billed_in, g.id, g.name, sum(l.amount)
      from work_order_line l join article a using (article_no) join article_group g on g.id = a.group_id
      where l.order_id = new.id group by g.id, g.name
    on conflict (month, group_id) do update set amount = turnover_group.amount + excluded.amount;
  -- And the list of what there is counts along, in the two tables an invoice adds to.
  update contents set row_count = (select count(*) from invoice) where name = 'Rechnungen';
  update contents set row_count = (select (select count(*) from turnover_month) + (select count(*) from turnover_customer) + (select count(*) from turnover_group))
    where name = 'Umsatz';
  return null;
end $$;

revoke execute on function line_guarded(), order_performed(), order_numbered(), order_invoiced() from public;
