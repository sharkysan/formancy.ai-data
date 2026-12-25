-- Once the firm's rows are loaded with their sums (0215): from here on an
-- order set to invoiced writes its invoice and moves the sums. Loaded after
-- them, so that seven thousand invoices are not written twice, and the sums
-- the generator wrote are the ones the database would have.
--
-- An invoice is never taken back or changed, and a customer or an article
-- group given another name would leave its sum under the old one: accounts.sql
-- lets nobody do either, and whoever widens it needs a trigger here.
create trigger work_order_line_guarded before insert or update or delete on firm.work_order_line
  for each row execute function firm.line_guarded();
create trigger work_order_numbered before update of status on firm.work_order
  for each row when (new.status = 'invoiced' and old.status <> 'invoiced') execute function firm.order_numbered();
create trigger work_order_invoiced after update of status on firm.work_order
  for each row when (new.status = 'invoiced' and old.status <> 'invoiced') execute function firm.order_invoiced();

-- Counted from the tables themselves, so that no page types a number.
insert into firm.contents (place, name, holds, row_count) values
  (1, 'Kundschaft', 'Name, Adresse und Zahlungsfrist', (select count(*) from firm.customer)),
  (2, 'Anlagen', 'Was bei wem steht, und wann der nächste Service fällig ist', (select count(*) from firm.installation)),
  (3, 'Artikel', 'Preis, Einheit, Artikelgruppe und Lieferant', (select count(*) from firm.article)),
  (4, 'Artikelgruppen', 'Wonach der Umsatz geordnet ist', (select count(*) from firm.article_group)),
  (5, 'Lieferanten', 'Woher die Artikel kommen', (select count(*) from firm.supplier)),
  (6, 'Mitarbeitende', 'Wer auf den Rapporten steht', (select count(*) from firm.employee)),
  (7, 'Offerten', 'Offen, angenommen oder abgelehnt', (select count(*) from firm.quotation)),
  (8, 'Offertpositionen', 'Artikel, Menge und Preis', (select count(*) from firm.quotation_line)),
  (9, 'Aufträge', 'Offen, erledigt oder verrechnet', (select count(*) from firm.work_order)),
  (10, 'Auftragspositionen', 'Artikel, Menge und Preis', (select count(*) from firm.work_order_line)),
  (11, 'Arbeitsrapporte', 'Wer an welchem Tag wie lange gearbeitet hat', (select count(*) from firm.work_report)),
  (12, 'Rechnungen', 'Betrag, Frist und was noch offen ist', (select count(*) from firm.invoice)),
  (13, 'Zahlungen', 'Tag und Betrag', (select count(*) from firm.payment)),
  (14, 'Mahnungen', 'Stufe, Tag und Gebühr', (select count(*) from firm.reminder)),
  (15, 'Umsatz', 'Je Monat, je Artikelgruppe und je Kundin oder Kunde',
    (select (select count(*) from firm.turnover_month) + (select count(*) from firm.turnover_customer) + (select count(*) from firm.turnover_group)));
