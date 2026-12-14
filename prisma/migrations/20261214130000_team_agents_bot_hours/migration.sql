-- AI-1: agent role for inbox team members
-- AI-2: WhatsApp bot working hours + outside-hours fallback message

alter table portal_users drop constraint if exists portal_users_role_check;
alter table portal_users
  add constraint portal_users_role_check
  check (role in ('dealer_admin', 'super_admin', 'agent'));

alter table portal_users drop constraint if exists portal_users_account_role_chk;
alter table portal_users
  add constraint portal_users_account_role_chk check (
    (role = 'super_admin' and account_id is null)
    or (role in ('dealer_admin', 'agent') and account_id is not null)
  );

alter table agent_routing_config
  add column if not exists timezone text not null default 'Asia/Kolkata';

alter table agent_routing_config
  add column if not exists working_hours_enabled boolean not null default false;

alter table agent_routing_config
  add column if not exists working_hours jsonb not null default '{"start":"09:00","end":"19:00","days":[1,2,3,4,5,6]}'::jsonb;

alter table agent_routing_config
  add column if not exists outside_hours_message text;
