-- Once a firm's rows are loaded with their sums (0215), under the search path
-- firm.sql set: from here on an order says when it was done, and one set to
-- invoiced writes its invoice and moves the sums. Loaded after them, so that seven thousand invoices are not written twice, and the sums
-- the generator wrote are the ones the database would have.
--
-- An invoice is never taken back or changed, and a customer or an article
-- group given another name would leave its sum under the old one: accounts.sql
-- lets nobody do either, and whoever widens it needs a trigger here.
create trigger work_order_line_guarded before insert or update or delete on work_order_line
  for each row execute function line_guarded();
create trigger work_order_performed before update of status on work_order
  for each row when (new.status <> old.status and new.status <> 'invoiced') execute function order_performed();
create trigger work_order_numbered before update of status on work_order
  for each row when (new.status = 'invoiced' and old.status <> 'invoiced') execute function order_numbered();
create trigger work_order_invoiced after update of status on work_order
  for each row when (new.status = 'invoiced' and old.status <> 'invoiced') execute function order_invoiced(:'vat', :'coin');
