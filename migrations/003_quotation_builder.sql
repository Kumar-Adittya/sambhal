-- Quotation builder: recipient contact + extra commercial fields + standard templates

alter table quotations add column if not exists recipient_name text;
alter table quotations add column if not exists recipient_whatsapp text;
alter table quotations add column if not exists stamp_duty numeric(14,2) default 0;
alter table quotations add column if not exists parking_charges numeric(14,2) default 0;
alter table quotations add column if not exists legal_charges numeric(14,2) default 0;
alter table quotations add column if not exists possession_timeline text;
alter table quotations add column if not exists dealer_notes text;
alter table quotations add column if not exists include_visit_invite boolean not null default false;

insert into quotation_templates (id, name, description) values
  ('professional', 'Professional Property Quotation', 'Full formal quotation with brokerage, registration, taxes and payment terms'),
  ('luxury', 'Premium Luxury Property Proposal', 'Premium proposal with parking, legal, stamp duty and possession timeline'),
  ('simple', 'Simple Property Price Estimate', 'Lightweight estimate — price, discount and total only'),
  ('visit_ready', 'Site Visit Quotation', 'Quote plus visit invite for buyers exploring a property'),
  ('buy_offer', 'Buy Offer Quotation', 'Complete buy offer with token, booking amount and payment schedule')
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description;
