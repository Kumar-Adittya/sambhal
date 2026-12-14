-- Hierarchical module ACL: superadmin → dealer account, dealer → agent user.
create table if not exists account_module_access (
  account_id uuid not null references accounts(id) on delete cascade,
  module_key text not null,
  enabled boolean not null default true,
  updated_by_user_id uuid references portal_users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (account_id, module_key)
);

create index if not exists account_module_access_account_idx
  on account_module_access (account_id);

create table if not exists user_module_access (
  user_id uuid not null references portal_users(id) on delete cascade,
  module_key text not null,
  enabled boolean not null default true,
  updated_by_user_id uuid references portal_users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (user_id, module_key)
);

create index if not exists user_module_access_user_idx
  on user_module_access (user_id);
