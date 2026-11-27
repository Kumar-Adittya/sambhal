-- Richer automation rules + explained execution logs

alter table automation_rules add column if not exists template_key text;
alter table automation_rules add column if not exists category text default 'general';
alter table automation_rules add column if not exists description text;
alter table automation_rules add column if not exists channel text default 'whatsapp';

create unique index if not exists automation_rules_account_template_key_uidx
  on automation_rules (account_id, template_key)
  where template_key is not null;

alter table automation_execution_logs add column if not exists explanation jsonb default '{}'::jsonb;
alter table automation_execution_logs add column if not exists trigger_event text;
alter table automation_execution_logs add column if not exists channel text;
alter table automation_execution_logs add column if not exists message_preview text;
alter table automation_execution_logs add column if not exists lead_name text;
alter table automation_execution_logs add column if not exists next_action text;
