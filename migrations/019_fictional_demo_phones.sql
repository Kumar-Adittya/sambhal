-- Replace real-looking phone numbers in demo tenants with fictional ones.
--
-- The old seed data used numbers such as 98200 11001 or 98765 43210. Those
-- are valid Indian mobile numbers that belong to real people, so tapping
-- WhatsApp or Call in the demo reached strangers.
--
-- New scheme: +91 followed by a national number that starts with 0
-- (stored as 9100000xxxxx). Indian mobiles start with 6-9, and 0 is the
-- trunk prefix that no Indian subscriber number ever starts with, so these
-- can never be dialled or opened on WhatsApp. The app also recognises them
-- (isFictionalPhone in src/lib/utils.ts) and hides call/WhatsApp actions.
--
-- Only rows in accounts with is_demo = true are touched, and only the
-- specific numbers the seed scripts wrote. Idempotent: the new numbers are
-- not in the map, so re-running changes nothing.

create table if not exists _demo_phone_map (old10 text primary key, new_num text not null);
truncate _demo_phone_map;

insert into _demo_phone_map (old10, new_num) values
  -- dealer contact numbers (Aura Estates, NestFind, Sharma Properties)
  ('9820011001', '910000010001'),
  ('9820011002', '910000010002'),
  ('9820011003', '910000010003'),
  -- visits, callback and inbox sample contacts
  ('9811122233', '910000030001'),
  ('9811122244', '910000030002'),
  ('9811122255', '910000030003'),
  ('9811100001', '910000030004'),
  ('9900001111', '910000030005'),
  -- Pilot Demo Realty
  ('9100000001', '910000040001'),
  ('9100000099', '910000040099'),
  -- portal integration sample leads
  ('9876543210', '910000050001'),
  ('9123456780', '910000050002'),
  ('9988776655', '910000050003'),
  ('9876501234', '910000050004'),
  ('9012345678', '910000050005'),
  ('9000555666', '910000050006');

-- seeded leads: 98200 00000 .. 98200 00205 (3 dealers x 6 leads)
insert into _demo_phone_map (old10, new_num)
select '98200' || lpad((d * 100 + i)::text, 5, '0'), '91000002' || lpad((d * 100 + i)::text, 4, '0')
from generate_series(0, 2) d, generate_series(0, 5) i
on conflict do nothing;

-- Pilot Demo Realty leads: 91100 00000 .. 91100 00007
insert into _demo_phone_map (old10, new_num)
select '91100000' || lpad(i::text, 2, '0'), '910000041' || lpad(i::text, 3, '0')
from generate_series(0, 7) i
on conflict do nothing;

create or replace function _demo_phone_fix(v text) returns text
language sql stable as $$
  select coalesce(
    (select m.new_num from _demo_phone_map m
      where length(regexp_replace(v, '\D', '', 'g')) between 10 and 12
        and m.old10 = right(regexp_replace(v, '\D', '', 'g'), 10)),
    v)
$$;

update dealer_profiles set mobile = _demo_phone_fix(mobile), whatsapp_number = _demo_phone_fix(whatsapp_number)
  where account_id in (select id from accounts where is_demo);
update account_wa set display_number = _demo_phone_fix(display_number)
  where account_id in (select id from accounts where is_demo);
update microsite_settings set contact_phone = _demo_phone_fix(contact_phone), contact_whatsapp = _demo_phone_fix(contact_whatsapp)
  where account_id in (select id from accounts where is_demo);
update brands set contact_phone = _demo_phone_fix(contact_phone), contact_whatsapp = _demo_phone_fix(contact_whatsapp)
  where account_id in (select id from accounts where is_demo);
update brand_microsite_settings set contact_phone = _demo_phone_fix(contact_phone), contact_whatsapp = _demo_phone_fix(contact_whatsapp)
  where account_id in (select id from accounts where is_demo);
update leads set mobile = _demo_phone_fix(mobile), whatsapp_number = _demo_phone_fix(whatsapp_number)
  where account_id in (select id from accounts where is_demo);
update visits set customer_phone = _demo_phone_fix(customer_phone)
  where account_id in (select id from accounts where is_demo);
update callback_requests set phone = _demo_phone_fix(phone)
  where account_id in (select id from accounts where is_demo);
update campaign_audience set phone = _demo_phone_fix(phone)
  where account_id in (select id from accounts where is_demo);
update quotations set recipient_whatsapp = _demo_phone_fix(recipient_whatsapp)
  where account_id in (select id from accounts where is_demo);
update conversations set wa_id = _demo_phone_fix(wa_id)
  where account_id in (select id from accounts where is_demo);
update wa_opt_outs set wa_id = _demo_phone_fix(wa_id)
  where account_id in (select id from accounts where is_demo);
update consent_records set subject_mobile = _demo_phone_fix(subject_mobile)
  where account_id in (select id from accounts where is_demo);
update communication_preferences set mobile = _demo_phone_fix(mobile)
  where account_id in (select id from accounts where is_demo);

-- free-text and JSON copies of the same numbers
do $$
declare m record;
begin
  for m in select old10, new_num from _demo_phone_map loop
    update wa_bot_configs set contact_details = replace(contact_details, m.old10, m.new_num)
      where account_id in (select id from accounts where is_demo) and contact_details like '%' || m.old10 || '%';
    update portal_webhook_events set payload = replace(payload::text, m.old10, right(m.new_num, 10))::jsonb
      where account_id in (select id from accounts where is_demo) and payload::text like '%' || m.old10 || '%';
  end loop;
end $$;

drop function _demo_phone_fix(text);
drop table _demo_phone_map;
