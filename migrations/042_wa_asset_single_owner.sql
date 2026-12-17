-- One WhatsApp phone number / WABA belongs to one Sambhaal workspace.
-- Additive and safe: each unique index is created only when existing data has no
-- cross-account duplicates, so this migration can never fail the build. When a
-- duplicate exists it raises a NOTICE; the app-level guard (findWaAssetOwnedElsewhere)
-- still blocks new duplicates, and the index is created on a later run after cleanup.
-- Demo seed placeholders ('demo-waba', 'demo-phone', 'demo-pilot-wa' …) are shared by
-- design across demo tenants and are excluded.

do $$
begin
  if not exists (
    select phone_number_id from account_wa
    where phone_number_id is not null and length(trim(phone_number_id)) > 0 and phone_number_id not like 'demo%'
    group by phone_number_id having count(distinct account_id) > 1
  ) then
    create unique index if not exists account_wa_phone_number_id_owner_uidx
      on account_wa (phone_number_id)
      where phone_number_id is not null and length(trim(phone_number_id)) > 0 and phone_number_id not like 'demo%';
  else
    raise notice 'account_wa: duplicate phone_number_id across accounts; unique index skipped';
  end if;

  if not exists (
    select waba_id from account_wa
    where waba_id is not null and length(trim(waba_id)) > 0 and waba_id not like 'demo%'
    group by waba_id having count(distinct account_id) > 1
  ) then
    create unique index if not exists account_wa_waba_id_owner_uidx
      on account_wa (waba_id)
      where waba_id is not null and length(trim(waba_id)) > 0 and waba_id not like 'demo%';
  else
    raise notice 'account_wa: duplicate waba_id across accounts; unique index skipped';
  end if;
end $$;
