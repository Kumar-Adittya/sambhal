-- Mirror of migrations/023_automation_safety_dedupe.sql

-- Phase 12: permanent event idempotency for automation_jobs.
-- One (account_id, dedupe_key) forever; retries update the same row.

-- Keep the newest job when historical duplicates exist across statuses.
delete from automation_jobs a
 using automation_jobs b
 where a.dedupe_key is not null
   and b.dedupe_key is not null
   and a.account_id = b.account_id
   and a.dedupe_key = b.dedupe_key
   and a.id <> b.id
   and (
     a.created_at < b.created_at
     or (a.created_at = b.created_at and a.id::text < b.id::text)
   );

drop index if exists automation_jobs_dedupe_uidx;

create unique index if not exists automation_jobs_dedupe_uidx
  on automation_jobs(account_id, dedupe_key)
  where dedupe_key is not null;
