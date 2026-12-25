-- The live demo's building services firm (0215): a schema of the demo's own
-- beside the fixture's, which stays as every suite loads it. Loaded by
-- deploy/demo/build.sh in the transaction that loads the fixture and both
-- data sets.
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
create schema firm;

create table firm.employee (
  id integer constraint pk_employee primary key,
  name varchar(80) not null,
  trade varchar(40) not null
);

create table firm.customer (
  customer_no integer constraint pk_customer primary key,
  name varchar(120) not null,
  contact varchar(80),
  street varchar(80) not null,
  postcode varchar(10) not null,
  city varchar(60) not null,
  email varchar(120),
  payment_days integer not null default 30 constraint ck_customer_payment_days check (payment_days between 0 and 120),
  active boolean not null default true,
  row_version integer not null default 1
);

create table firm.installation (
  id integer constraint pk_installation primary key,
  customer_no integer not null constraint fk_installation_customer references firm.customer,
  kind varchar(30) not null constraint ck_installation_kind check (kind in ('Heizung', 'Lüftung', 'Sanitär', 'Kälte')),
  model varchar(80) not null,
  installed_on date not null,
  next_service_on date
);
create index ix_installation_customer on firm.installation (customer_no);

create table firm.supplier (
  id integer constraint pk_supplier primary key,
  name varchar(80) not null,
  city varchar(60) not null
);

create table firm.article_group (
  id integer constraint pk_article_group primary key,
  name varchar(60) not null
);

create table firm.article (
  article_no varchar(12) constraint pk_article primary key,
  group_id integer not null constraint fk_article_group references firm.article_group,
  supplier_id integer constraint fk_article_supplier references firm.supplier,
  name varchar(120) not null,
  unit varchar(10) not null,
  price numeric(10, 2) not null constraint ck_article_price check (price >= 0),
  active boolean not null default true
);

create table firm.quotation (
  id integer constraint pk_quotation primary key,
  customer_no integer not null constraint fk_quotation_customer references firm.customer,
  quoted_on date not null,
  valid_until date,
  status varchar(20) not null constraint ck_quotation_status check (status in ('open', 'accepted', 'declined')),
  amount numeric(12, 2) not null
);
create index ix_quotation_customer on firm.quotation (customer_no);

create table firm.quotation_line (
  quotation_id integer not null constraint fk_quotation_line_quotation references firm.quotation,
  line_no integer not null,
  article_no varchar(12) not null constraint fk_quotation_line_article references firm.article,
  quantity numeric(10, 2) not null,
  unit_price numeric(10, 2) not null,
  constraint pk_quotation_line primary key (quotation_id, line_no)
);

create table firm.work_order (
  id bigint generated always as identity constraint pk_work_order primary key,
  customer_no integer not null constraint fk_work_order_customer references firm.customer,
  installation_id integer constraint fk_work_order_installation references firm.installation,
  quotation_id integer constraint fk_work_order_quotation references firm.quotation,
  ordered_on date not null,
  status varchar(20) not null constraint ck_work_order_status check (status in ('open', 'done', 'invoiced')),
  remark varchar(200),
  billing_name varchar(120) not null,
  billing_contact varchar(80),
  billing_street varchar(80) not null,
  billing_postcode varchar(10) not null,
  billing_city varchar(60) not null,
  -- Its invoice's number, which it has from the moment it is invoiced and not before: a number given to a draft is a gap in the books.
  invoice_no varchar(20) constraint uq_work_order_invoice_no unique,
  invoiced_on date not null,
  due_on date not null,
  reference char(27) not null,
  row_version integer not null default 1,
  constraint ck_work_order_due check (due_on >= invoiced_on)
);
create index ix_work_order_customer on firm.work_order (customer_no);
create index ix_work_order_status on firm.work_order (status, ordered_on);

create table firm.work_order_line (
  order_id bigint not null constraint fk_work_order_line_order references firm.work_order on delete cascade,
  line_no integer not null,
  article_no varchar(12) not null constraint fk_work_order_line_article references firm.article,
  description varchar(120) not null,
  unit varchar(10) not null,
  quantity numeric(10, 2) not null constraint ck_work_order_line_quantity check (quantity > 0),
  unit_price numeric(10, 2) not null constraint ck_work_order_line_price check (unit_price >= 0),
  row_version integer not null default 1,
  -- What the line comes to, rounded here and nowhere else: the turnover, the invoice and whoever prints one read it.
  amount numeric(12, 2) not null generated always as (round(quantity * unit_price, 2)) stored,
  constraint pk_work_order_line primary key (order_id, line_no)
);

create table firm.work_report (
  id integer constraint pk_work_report primary key,
  order_id bigint not null constraint fk_work_report_order references firm.work_order on delete cascade,
  employee_id integer not null constraint fk_work_report_employee references firm.employee,
  worked_on date not null,
  hours numeric(4, 2) not null constraint ck_work_report_hours check (hours > 0 and hours <= 12)
);
create index ix_work_report_order on firm.work_report (order_id);

create table firm.invoice (
  invoice_no varchar(20) constraint pk_invoice primary key,
  order_id bigint not null constraint uq_invoice_order unique constraint fk_invoice_order references firm.work_order,
  customer_no integer not null constraint fk_invoice_customer references firm.customer,
  invoiced_on date not null,
  due_on date not null,
  amount numeric(12, 2) not null,
  open_amount numeric(12, 2) not null constraint ck_invoice_open check (open_amount between 0 and amount)
);
create index ix_invoice_customer on firm.invoice (customer_no);
create index ix_invoice_open on firm.invoice (due_on) where open_amount > 0;

create table firm.payment (
  id integer constraint pk_payment primary key,
  invoice_no varchar(20) not null constraint fk_payment_invoice references firm.invoice,
  paid_on date not null,
  amount numeric(12, 2) not null constraint ck_payment_amount check (amount > 0)
);
create index ix_payment_invoice on firm.payment (invoice_no);

create table firm.reminder (
  id integer constraint pk_reminder primary key,
  invoice_no varchar(20) not null constraint fk_reminder_invoice references firm.invoice,
  sent_on date not null,
  level integer not null constraint ck_reminder_level check (level between 1 and 3),
  fee numeric(6, 2) not null
);
create index ix_reminder_invoice on firm.reminder (invoice_no);

-- A month as a chart names it under its bar, "Nov 26": to_char() would write
-- it by the server's language, and is not immutable for a column to rest on.
create function firm.month_label(month date) returns varchar(8) immutable strict language sql as $$
  select (array['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'])[extract(month from month)::integer]
    || ' ' || lpad((extract(year from month)::integer % 100)::text, 2, '0')
$$;

-- The firm's business year, which ends with September: "2025/26".
create function firm.business_year(month date) returns varchar(7) immutable strict language sql as $$
  select began::text || '/' || lpad(((began + 1) % 100)::text, 2, '0')
    from (select extract(year from month)::integer - case when extract(month from month) < 10 then 1 else 0 end) as year(began)
$$;

-- What the charts read, a row a month, a customer a year and a group a month.
create table firm.turnover_month (
  month date constraint pk_turnover_month primary key,
  amount numeric(14, 2) not null,
  label varchar(8) not null generated always as (firm.month_label(month)) stored,
  business_year varchar(7) not null generated always as (firm.business_year(month)) stored
);
create table firm.turnover_customer (
  year integer not null,
  customer_no integer not null constraint fk_turnover_customer_customer references firm.customer,
  name varchar(120) not null,
  amount numeric(14, 2) not null,
  constraint pk_turnover_customer primary key (year, customer_no)
);
create table firm.turnover_group (
  month date not null,
  group_id integer not null constraint fk_turnover_group_group references firm.article_group,
  name varchar(60) not null,
  amount numeric(14, 2) not null,
  label varchar(8) not null generated always as (firm.month_label(month)) stored,
  constraint pk_turnover_group primary key (month, group_id)
);

-- What there is to look around in: each table of the firm's as its people
-- call it, what it holds, and how many rows.
create table firm.contents (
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
create function firm.line_guarded() returns trigger language plpgsql set search_path = pg_catalog, firm as $$
begin
  perform from firm.work_order where id in (old.order_id, new.order_id) order by id for share;
  if exists (select from firm.work_order where id in (old.order_id, new.order_id) and status = 'invoiced') then
    raise exception 'formancy: refused: The order is invoiced: its lines are its invoice’s.';
  end if;
  return coalesce(new, old);
end $$;

-- The next number after the last invoice's, given as the order is invoiced:
-- one after the other, so that two at the same moment get two.
create function firm.order_numbered() returns trigger
language plpgsql security definer set search_path = pg_catalog, firm as $$
begin
  perform pg_advisory_xact_lock(215);
  select 'R-' || extract(year from new.invoiced_on)::text || '-' || lpad((coalesce(max(right(invoice_no, 5)::integer), 0) + 1)::text, 5, '0')
    into new.invoice_no from firm.invoice;
  return new;
end $$;

-- An order set to invoiced has its invoice from then on, at what its lines
-- come to with the tax, to five Rappen: apps/live-demo/src/firm/model.ts's
-- invoiceCents, which load.integration.test.ts holds this to. And what it
-- billed is turnover, without the tax, in the month of the invoice: work
-- nobody has billed is none. As the functions' owner, in a search path of its
-- own: whoever takes an order to its invoice may write neither.
create function firm.order_invoiced() returns trigger
language plpgsql security definer set search_path = pg_catalog, firm as $$
declare
  net numeric(14, 2);
  total numeric(12, 2);
  billed_in date := date_trunc('month', new.invoiced_on)::date;
begin
  select coalesce(sum(amount), 0) into net from firm.work_order_line where order_id = new.id;
  total := floor(((net + round(net * 0.081, 2)) * 100 + 2) / 5) * 5 / 100;
  insert into firm.invoice (invoice_no, order_id, customer_no, invoiced_on, due_on, amount, open_amount)
    values (new.invoice_no, new.id, new.customer_no, new.invoiced_on, new.due_on, total, total);
  insert into firm.turnover_month (month, amount) values (billed_in, net)
    on conflict (month) do update set amount = turnover_month.amount + excluded.amount;
  insert into firm.turnover_customer (year, customer_no, name, amount)
    select extract(year from new.invoiced_on)::integer, customer_no, name, net from firm.customer where customer_no = new.customer_no
    on conflict (year, customer_no) do update set amount = turnover_customer.amount + excluded.amount;
  insert into firm.turnover_group (month, group_id, name, amount)
    select billed_in, g.id, g.name, sum(l.amount)
      from firm.work_order_line l join firm.article a using (article_no) join firm.article_group g on g.id = a.group_id
      where l.order_id = new.id group by g.id, g.name
    on conflict (month, group_id) do update set amount = turnover_group.amount + excluded.amount;
  -- And the list of what there is counts along, in the two tables an invoice adds to.
  update firm.contents set row_count = (select count(*) from firm.invoice) where name = 'Rechnungen';
  update firm.contents set row_count = (select (select count(*) from firm.turnover_month) + (select count(*) from firm.turnover_customer) + (select count(*) from firm.turnover_group))
    where name = 'Umsatz';
  return null;
end $$;

revoke execute on function firm.line_guarded(), firm.order_numbered(), firm.order_invoiced() from public;
