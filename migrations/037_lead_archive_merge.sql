-- 037: Lead management — lost-state tracking, archive, merge.
-- Additive only: three nullable columns + one reason column, indexes, and a
-- trigger. No rows are deleted. Safe to re-run.

alter table leads add column if not exists lost_at timestamptz;
alter table leads add column if not exists archived_at timestamptz;
alter table leads add column if not exists archive_reason text;
alter table leads add column if not exists merged_into_id uuid references leads(id) on delete set null;

-- Backfill: when did each currently-lost lead enter the lost state?
-- Prefer the latest "Status changed to lost/not_interested" activity; fall back to
-- updated_at. updated_at is never earlier than the real entry time, so the
-- fallback can only delay archiving, never archive early.
update leads l
set lost_at = coalesce(
  (select max(a.created_at)
     from lead_activities a
    where a.lead_id = l.id
      and a.activity_type = 'status_change'
      and a.body in ('Status changed to lost', 'Status changed to not_interested')),
  l.updated_at,
  l.created_at
)
where l.status in ('lost', 'not_interested')
  and l.lost_at is null;

-- Keep lost_at correct on every write path (API, automations, inbox, imports).
create or replace function leads_track_lost_state() returns trigger as $$
begin
  if new.status in ('lost', 'not_interested') then
    if tg_op = 'INSERT' then
      new.lost_at := coalesce(new.lost_at, now());
    elsif old.status is distinct from new.status
      and old.status not in ('lost', 'not_interested') then
      new.lost_at := now();
    elsif new.lost_at is null then
      new.lost_at := coalesce(old.lost_at, now());
    end if;
  else
    new.lost_at := null;
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists leads_track_lost_state_trg on leads;
create trigger leads_track_lost_state_trg
  before insert or update of status on leads
  for each row execute function leads_track_lost_state();

create index if not exists leads_account_archived_idx on leads(account_id, archived_at);
create index if not exists leads_lost_at_idx on leads(lost_at)
  where archived_at is null and lost_at is not null;
create index if not exists leads_merged_into_idx on leads(merged_into_id)
  where merged_into_id is not null;
