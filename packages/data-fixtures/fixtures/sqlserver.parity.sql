-- The parity schema, SQL Server edition (0028).
--
-- postgres.parity.sql in T-SQL; read that file's header for what each table
-- is for. The differences below are the dialect's.
--
-- tenant_item.tenant_code is nvarchar(10) under the database's own collation,
-- SQL_Latin1_General_CP1_CI_AS: case-insensitive, accent-sensitive, and like
-- every SQL Server collation blind to trailing spaces, so tenant `acme` read
-- `acme `'s rows under a BIN2-only comparison (C2-table). An nvarchar column
-- is the case where an exact filter can still seek its index (C5b).
--
-- A trigger cannot return a result set, so contended's trigger locks row 2
-- into a variable. guarded's trigger runs AFTER the write, as most do on SQL
-- Server, and its error rolls the write back. Batches are separated by GO.

create schema parity;
GO

create table parity.tenant_item (
  tenant_code nvarchar(10) not null,
  item_no int not null,
  fixed_code char(3) not null,
  label nvarchar(50) not null,
  version int not null constraint df_tenant_item_version default 0,
  constraint pk_tenant_item primary key (tenant_code, item_no)
);
create index ix_tenant_item_fixed_code on parity.tenant_item (fixed_code);

insert into parity.tenant_item (tenant_code, item_no, fixed_code, label) values
  (N'acme', 1, 'AB', N'Lower'),
  (N'ACME', 2, 'ab', N'Upper'),
  (N'acme ', 3, 'AB', N'Trailing'),
  (N'Acmé', 4, 'AB', N'Accent');
with numbers as (
  select top (20000) row_number() over (order by (select null)) as n
  from sys.all_objects as a cross join sys.all_objects as b
)
insert into parity.tenant_item (tenant_code, item_no, fixed_code, label)
  select N'fill-' + convert(nvarchar(10), n), n + 10, 'XY', N'Filler' from numbers;

create table parity.item_use (
  id int not null constraint pk_item_use primary key,
  tenant_code nvarchar(10) not null,
  item_no int not null,
  constraint fk_item_use_item foreign key (tenant_code, item_no) references parity.tenant_item (tenant_code, item_no)
);

-- The uuid is inserted upper case, as SQL Server prints one; its label is
-- lower case on both engines. The double is the sum of two floats, not a
-- literal, which T-SQL would read as a decimal first.
create table parity.display_kinds (
  id int not null constraint pk_display_kinds primary key,
  t nvarchar(20) not null,
  fixed char(5) not null,
  i bigint not null,
  d decimal(14, 2) not null,
  b bit not null,
  f float not null,
  r real not null,
  dt date not null,
  tm time(3) not null,
  ts datetimeoffset(3) not null,
  tz datetime2(3) not null,
  u uniqueidentifier not null
);
insert into parity.display_kinds values (
  1, N'Text', 'AB', 9007199254740993, 12.50, 1, cast(0.1 as float) + cast(0.2 as float), 1234567.875, '2026-10-08', '10:34:56.789',
  '2026-10-08T10:34:56.789+02:00', '2026-10-08T10:34:56.789', 'A0EEBC99-9C0B-4EF8-BB6D-6BB9BD380A11'
);

create table parity.display_use (
  id int not null constraint pk_display_use primary key,
  kinds_id int not null constraint fk_display_use_kinds references parity.display_kinds (id)
);

-- 'refuse' is THROW 50001, 'odd' a RAISERROR the adapter does not recognise
-- (50000), 'slow' waits a second (C9).
create table parity.guarded (
  id int not null constraint pk_guarded primary key,
  note nvarchar(50) null,
  version int not null constraint df_guarded_version default 0
);
GO
create trigger parity.tr_guarded on parity.guarded after insert, update as
begin
  set nocount on;
  if exists (select 1 from inserted where note = N'refuse') throw 50001, N'guarded refuses this note', 1;
  if exists (select 1 from inserted where note = N'odd') raiserror(N'guarded found an odd note', 16, 1);
  if exists (select 1 from inserted where note = N'slow') waitfor delay '00:00:01';
end
GO

-- A write declined without an error: an INSTEAD OF trigger that does nothing (C9b).
create table parity.declined (
  id int not null constraint pk_declined primary key,
  note nvarchar(50) null
);
GO
create trigger parity.tr_declined on parity.declined instead of insert as
begin
  set nocount on;
end
GO

-- An identity a write names: 544 on insert, 8102 on update (C8).
create table parity.generated (
  id int identity(1, 1) not null constraint pk_generated primary key,
  note nvarchar(50) null
);

create table parity.contended (
  id int not null constraint pk_contended primary key,
  note nvarchar(50) null,
  version int not null constraint df_contended_version default 0
);
insert into parity.contended (id, note) values (1, N'one'), (2, N'two');
GO
create trigger parity.tr_contended on parity.contended after update as
begin
  set nocount on;
  declare @locked int;
  if exists (select 1 from inserted where id = 1)
    select @locked = id from parity.contended with (updlock, rowlock) where id = 2;
end
GO

-- What a delete is held to (0050): postgres.parity.sql's tables. SQL Server
-- has no RESTRICT, so removable_restrict's key is NO ACTION, which refuses
-- the same delete with the same error number; it has no rules, so
-- removable_ruled is a table and nothing more. A trigger runs AFTER the
-- delete, so 'refuse' rolls it back, and 'restore' inserts the row again
-- under IDENTITY_INSERT; removable_declined's INSTEAD OF trigger declines
-- every delete without an error.
create table parity.removable (
  id int identity(1, 1) not null constraint pk_removable primary key,
  tenant_id int not null,
  note nvarchar(50) null,
  version int not null constraint df_removable_version default 1
);
create table parity.removable_child (
  id int identity(1, 1) not null constraint pk_removable_child primary key,
  removable_id int not null constraint fk_removable_child_removable references parity.removable (id),
  note nvarchar(50) null,
  version int not null constraint df_removable_child_version default 1
);
create table parity.removable_restrict (
  id int identity(1, 1) not null constraint pk_removable_restrict primary key,
  removable_id int not null constraint fk_removable_restrict_removable references parity.removable (id)
);
create table parity.removable_self (
  id int identity(1, 1) not null constraint pk_removable_self primary key,
  parent_id int null constraint fk_removable_self_parent references parity.removable_self (id),
  version int not null constraint df_removable_self_version default 1
);
create table parity.keyed (
  code nvarchar(10) not null constraint pk_keyed primary key,
  note nvarchar(50) null,
  version int not null constraint df_keyed_version default 1
);
create table parity.removable_triggered (
  id int identity(1, 1) not null constraint pk_removable_triggered primary key,
  note nvarchar(50) null,
  version int not null constraint df_removable_triggered_version default 1
);
create table parity.removable_log (
  id int not null,
  note nvarchar(50) null
);
GO
create trigger parity.tr_removable_triggered on parity.removable_triggered after delete as
begin
  set nocount on;
  if exists (select 1 from deleted where note = N'refuse') throw 50001, N'removable_triggered refuses this delete', 1;
  if exists (select 1 from deleted where note = N'restore')
  begin
    set identity_insert parity.removable_triggered on;
    insert into parity.removable_triggered (id, note, version) select id, note, version from deleted where note = N'restore';
    set identity_insert parity.removable_triggered off;
  end
  insert into parity.removable_log (id, note) select id, note from deleted where note = N'log';
end
GO
create table parity.removable_declined (
  id int identity(1, 1) not null constraint pk_removable_declined primary key,
  note nvarchar(50) null,
  version int not null constraint df_removable_declined_version default 1
);
GO
create trigger parity.tr_removable_declined on parity.removable_declined instead of delete as
begin
  set nocount on;
end
GO
create table parity.removable_ruled (
  id int identity(1, 1) not null constraint pk_removable_ruled primary key,
  note nvarchar(50) null,
  version int not null constraint df_removable_ruled_version default 1
);
GO

-- What a delete reaches past its record (0051): postgres.parity.sql's
-- tables. SQL Server's unique key treats NULLs as equal, so the one over
-- removable_null's reference takes its id too, as PostgreSQL's does, and
-- holds any number of cleared rows.
create table parity.removable_parent (
  id int identity(1, 1) not null constraint pk_removable_parent primary key,
  tenant_id int not null,
  note nvarchar(50) null,
  version int not null constraint df_removable_parent_version default 1
);
create table parity.removable_cascade (
  id int identity(1, 1) not null constraint pk_removable_cascade primary key,
  parent_id int not null constraint fk_removable_cascade_parent references parity.removable_parent (id) on delete cascade,
  note nvarchar(50) null,
  version int not null constraint df_removable_cascade_version default 1
);
create table parity.removable_grandchild (
  id int identity(1, 1) not null constraint pk_removable_grandchild primary key,
  cascade_id int not null constraint fk_removable_grandchild_cascade references parity.removable_cascade (id) on delete cascade,
  note nvarchar(50) null
);
create table parity.removable_null (
  id int identity(1, 1) not null constraint pk_removable_null primary key,
  parent_id int null constraint fk_removable_null_parent references parity.removable_parent (id) on delete set null,
  note nvarchar(50) null,
  version int not null constraint df_removable_null_version default 1,
  constraint uq_removable_null_parent unique (parent_id, id)
);
GO

-- A party, and its company details (0109): a table whose key is its foreign
-- key onto the party's, so a party has at most one row of it, which a form
-- generated as a section of the party shows under it while its kind is
-- company. Both versioned by a column the module moves, so both update.
create table parity.party (
  id int identity(1, 1) not null constraint pk_party primary key,
  tenant_id int not null,
  name nvarchar(100) not null,
  kind nvarchar(20) not null,
  version int not null constraint df_party_version default 1
);
create table parity.party_company (
  party_id int not null constraint pk_party_company primary key constraint fk_party_company_party references parity.party (id),
  vat_no nvarchar(20) not null,
  version int not null constraint df_party_company_version default 1
);
GO

-- A product's prices per tenant (0113): each version valid from valid_from
-- until, not including, valid_to, the open one NULL there. The key is the
-- chain's -- tenant and product -- and the start, so one product's prices
-- are one chain. Versioned by a column the module moves. price_declined is
-- the same, but an AFTER UPDATE trigger moves a version that has ended to
-- another product: no INSTEAD OF trigger, which the batch refuses, can keep
-- the next version out, and this keeps the batch from finding again the
-- row it ended, so the next version is not inserted.
create table parity.price (
  tenant_id int not null,
  product_no int not null,
  valid_from date not null,
  valid_to date null,
  amount decimal(18, 4) not null,
  note nvarchar(50) null,
  version int not null constraint df_price_version default 1,
  constraint pk_price primary key (tenant_id, product_no, valid_from)
);
create table parity.price_declined (
  tenant_id int not null,
  product_no int not null,
  valid_from date not null,
  valid_to date null,
  amount decimal(18, 4) not null,
  note nvarchar(50) null,
  version int not null constraint df_price_declined_version default 1,
  constraint pk_price_declined primary key (tenant_id, product_no, valid_from)
);
GO
create trigger parity.tr_price_declined on parity.price_declined after update as
begin
  set nocount on;
  update [p] set [product_no] = [p].[product_no] + 1000
  from parity.price_declined as [p]
  join inserted as [i] on [i].[tenant_id] = [p].[tenant_id] and [i].[product_no] = [p].[product_no] and [i].[valid_from] = [p].[valid_from]
  where [i].[valid_to] is not null;
end
GO

-- What the server stamps (0153), as postgres.parity.sql's audited is. Its
-- instants are datetimeoffset at SQL Server's default precision, 7, and
-- logged_at is datetime, which keeps 1/300 s, where PostgreSQL's is
-- timestamp(3).
create table parity.audited (
  id int identity(1, 1) not null constraint pk_audited primary key,
  tenant_id int not null,
  note nvarchar(50) null,
  created_by nvarchar(40) not null,
  created_at datetimeoffset not null,
  created_in nvarchar(20) null,
  changed_by nvarchar(40) null,
  changed_at datetime2 null,
  changed_on date null,
  logged_at datetime null,
  noted_at datetimeoffset not null constraint df_audited_noted_at default sysdatetimeoffset(),
  version int not null constraint df_audited_version default 1
);
create table parity.audited_price (
  tenant_id int not null,
  product_no int not null,
  valid_from date not null,
  valid_to date null,
  amount decimal(18, 4) not null,
  created_by nvarchar(40) not null,
  created_at datetimeoffset not null,
  version int not null constraint df_audited_price_version default 1,
  constraint pk_audited_price primary key (tenant_id, product_no, valid_from)
);
GO

-- A record and the rows saved with it (0155), as postgres.parity.sql's
-- saved_order is. The note columns are varchar under the database's
-- collation, code page 1252, which has no 'Ł': SQL Server stores its best
-- fit without an error, which the save's text check refuses. The lines'
-- trigger is one trigger for every event, over `inserted` and `deleted`;
-- the marks' holds the application lock with sp_getapplock, shared, for
-- the transaction, sleeps with WAITFOR, and refuses a mark noted
-- 'declined' with THROW 50001, at severity 16.
create table parity.saved_order (
  id int identity(1, 1) not null constraint pk_saved_order primary key,
  tenant_id int not null,
  note varchar(50) null constraint ck_saved_order_note check (note <> 'refused'),
  total int not null constraint df_saved_order_total default 0,
  version int not null constraint df_saved_order_version default 1
);
create table parity.saved_line (
  id int identity(1, 1) not null constraint pk_saved_line primary key,
  order_id int not null constraint fk_saved_line_order references parity.saved_order (id) on delete cascade,
  line_no int not null,
  quantity int not null constraint ck_saved_line_quantity check (quantity >= 0),
  note varchar(50) null,
  version int not null constraint df_saved_line_version default 1,
  constraint uq_saved_line_no unique (order_id, line_no)
);
create table parity.saved_mark (
  id int identity(1, 1) not null constraint pk_saved_mark primary key,
  order_id int not null constraint fk_saved_mark_order references parity.saved_order (id) on delete cascade,
  mark_no int not null,
  note varchar(50) null,
  version int not null constraint df_saved_mark_version default 1,
  constraint uq_saved_mark_no unique (order_id, mark_no)
);
create table parity.saved_account (
  code varchar(20) not null constraint pk_saved_account primary key,
  tenant_id int not null,
  note varchar(50) null,
  version int not null constraint df_saved_account_version default 1
);
create table parity.saved_entry (
  id int identity(1, 1) not null constraint pk_saved_entry primary key,
  account_code varchar(20) not null constraint fk_saved_entry_account references parity.saved_account (code),
  entry_no int not null,
  amount int not null,
  version int not null constraint df_saved_entry_version default 1,
  constraint uq_saved_entry_no unique (account_code, entry_no)
);
GO
create trigger parity.tr_saved_line_total on parity.saved_line after insert, update, delete as
begin
  set nocount on;
  update o set total = (select coalesce(sum(l.quantity), 0) from parity.saved_line as l where l.order_id = o.id), version = o.version + 1
  from parity.saved_order as o
  where o.id in (select order_id from inserted union select order_id from deleted);
end
GO
create trigger parity.tr_saved_mark on parity.saved_mark after insert as
begin
  set nocount on;
  declare @held int;
  if exists (select 1 from inserted where note = 'race')
    exec @held = sp_getapplock @Resource = N'parity.saved_mark', @LockMode = N'Shared', @LockOwner = N'Transaction', @LockTimeout = 30000;
  if exists (select 1 from inserted where note = 'slow')
    waitfor delay '00:00:00.200';
  if exists (select 1 from inserted where note = 'stuck')
    waitfor delay '00:00:02';
  if exists (select 1 from inserted where note = 'declined')
    throw 50001, N'formancy: refused: This mark is not taken.', 1;
end
GO

-- A lookup narrowed by a field of its record (0190), as postgres.parity.sql
-- has it.
create table parity.region (
  code char(2) not null constraint pk_region primary key,
  name nvarchar(50) not null
);
create table parity.town (
  id int not null constraint pk_town primary key,
  tenant_id int not null,
  region_code char(2) not null constraint fk_town_region references parity.region (code),
  name nvarchar(50) not null
);
create table parity.visit (
  id int identity(1, 1) not null constraint pk_visit primary key,
  tenant_id int not null,
  region_code char(2) null constraint fk_visit_region references parity.region (code),
  town_id int null constraint fk_visit_town references parity.town (id),
  note nvarchar(50) null,
  version int not null constraint df_visit_version default 1
);
insert into parity.region (code, name) values ('N', N'North'), ('S', N'South'), ('E', N'East');
insert into parity.town (id, tenant_id, region_code, name) values
  (1, 1, 'N', N'Northport'),
  (2, 1, 'N', N'Northfield'),
  (3, 1, 'S', N'Southby'),
  (4, 2, 'N', N'Norvik');
insert into parity.visit (tenant_id, region_code, town_id, note) values
  (1, 'N', 1, N'Agrees'),
  (1, 'N', 3, N'Disagrees'),
  (1, null, null, N'Neither');

update statistics parity.tenant_item with fullscan;
