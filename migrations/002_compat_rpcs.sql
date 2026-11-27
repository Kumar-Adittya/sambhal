-- Compatibility RPCs matching the existing Sambhal automation surface.
-- These are safe stubs for PGlite/Postgres; production Supabase can replace bodies.

create or replace function get_context(phone_number_id text, wa_id text)
returns jsonb
language plpgsql
as $$
declare
  result jsonb;
begin
  select jsonb_build_object(
    'account_id', c.account_id,
    'conversation_id', c.id,
    'customer_name', c.customer_name,
    'status', c.status,
    'property_context_id', c.property_context_id,
    'human_takeover_until', c.human_takeover_until
  )
  into result
  from conversations c
  join account_wa w on w.account_id = c.account_id
  where w.phone_number_id = get_context.phone_number_id
    and c.wa_id = get_context.wa_id
  limit 1;
  return coalesce(result, '{}'::jsonb);
end;
$$;

create or replace function save_turn(p jsonb)
returns uuid
language plpgsql
as $$
declare
  conv_id uuid;
  acct uuid;
begin
  acct := nullif(p->>'account_id', '')::uuid;
  conv_id := nullif(p->>'conversation_id', '')::uuid;

  if conv_id is null then
    insert into conversations (account_id, wa_id, customer_name, status, last_message_at)
    values (acct, p->>'wa_id', p->>'customer_name', coalesce(p->>'status','bot'), now())
    on conflict (account_id, wa_id) do update
      set last_message_at = now(),
          customer_name = coalesce(excluded.customer_name, conversations.customer_name)
    returning id into conv_id;
  end if;

  insert into conversation_messages (conversation_id, account_id, direction, body, is_automated, template_name)
  values (
    conv_id,
    acct,
    coalesce(p->>'direction','inbound'),
    coalesce(p->>'body',''),
    coalesce((p->>'is_automated')::boolean, false),
    p->>'template_name'
  );

  update conversations set last_message_at = now() where id = conv_id;
  return conv_id;
end;
$$;

-- Sheet sync that NEVER deactivates manually created listings.
create or replace function sync_listings(account uuid, rows jsonb)
returns jsonb
language plpgsql
as $$
declare
  item jsonb;
  upserted int := 0;
  deactivated int := 0;
  codes text[] := '{}';
begin
  for item in select * from jsonb_array_elements(rows)
  loop
    codes := array_append(codes, item->>'property_code');
    insert into listings as l (
      account_id, property_code, title, property_type, listing_type, category, city, locality,
      address, price, bhk, bathrooms, area, amenities, description, images, availability, featured, source, sheet_row_id, active
    ) values (
      account,
      item->>'property_code',
      coalesce(item->>'title','Untitled'),
      coalesce(item->>'property_type','Apartment'),
      coalesce(item->>'listing_type','buy'),
      coalesce(item->>'category','residential'),
      coalesce(item->>'city','Unknown'),
      coalesce(item->>'locality','Unknown'),
      item->>'address',
      coalesce((item->>'price')::numeric, 0),
      nullif(item->>'bhk','')::numeric,
      nullif(item->>'bathrooms','')::numeric,
      nullif(item->>'area','')::numeric,
      coalesce(array(select jsonb_array_elements_text(coalesce(item->'amenities','[]'::jsonb))), '{}'),
      item->>'description',
      coalesce(array(select jsonb_array_elements_text(coalesce(item->'images','[]'::jsonb))), '{}'),
      coalesce(item->>'availability','available'),
      coalesce((item->>'featured')::boolean, false),
      'sheet',
      item->>'sheet_row_id',
      true
    )
    on conflict (account_id, property_code) do update set
      title = excluded.title,
      property_type = excluded.property_type,
      listing_type = excluded.listing_type,
      category = excluded.category,
      city = excluded.city,
      locality = excluded.locality,
      address = excluded.address,
      price = excluded.price,
      bhk = excluded.bhk,
      bathrooms = excluded.bathrooms,
      area = excluded.area,
      amenities = excluded.amenities,
      description = excluded.description,
      images = excluded.images,
      availability = excluded.availability,
      featured = excluded.featured,
      sheet_row_id = excluded.sheet_row_id,
      updated_at = now(),
      active = case when l.source = 'manual' then l.active else true end,
      source = case when l.source = 'manual' then l.source else 'sheet' end;
    upserted := upserted + 1;
  end loop;

  update listings
  set active = false, updated_at = now()
  where account_id = account
    and source = 'sheet'
    and (property_code <> all (codes) or codes is null);
  get diagnostics deactivated = row_count;

  return jsonb_build_object('upserted', upserted, 'deactivated_sheet_only', deactivated);
end;
$$;

create or replace function enforce_job_limit()
returns trigger
language plpgsql
as $$
declare
  cap int;
  current_count int;
begin
  select max_jobs into cap from usage_caps where account_id = new.account_id;
  cap := coalesce(cap, 4);
  select count(*)::int into current_count from jobs where account_id = new.account_id and enabled = true;
  if tg_op = 'INSERT' and new.enabled and current_count >= cap then
    raise exception 'Job limit reached for account';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_enforce_job_limit on jobs;
create trigger trg_enforce_job_limit
before insert or update on jobs
for each row execute function enforce_job_limit();
