-- Once the firm's rows are loaded with their sums (0215): from here on every
-- change of a line moves them. Loaded after them, so that thirty thousand
-- lines do not each update three rows, and the sums the generator wrote are
-- the ones the database would have.
--
-- They follow the lines alone. An order given another day or another
-- customer, or a customer or an article group another name, would leave them
-- behind: accounts.sql lets nobody do so, and whoever widens it needs a
-- trigger here.
create trigger work_order_line_counted after insert or update of order_id, article_no, quantity, unit_price or delete on firm.work_order_line
  for each row execute function firm.line_changed();
create trigger work_order_going before delete on firm.work_order
  for each row execute function firm.order_going();
create trigger work_order_line_guarded before insert or update or delete on firm.work_order_line
  for each row execute function firm.line_guarded();
create trigger work_order_invoiced after update of status on firm.work_order
  for each row when (new.status = 'invoiced' and old.status <> 'invoiced') execute function firm.order_invoiced();
