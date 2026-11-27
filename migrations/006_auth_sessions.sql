-- Portal auth: dealer_admin (per account) + super_admin
-- Matches architecture: session carries account_id; demo mode labeled in seed.

create table if not exists portal_users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  password_hash text not null,
  role text not null check (role in ('dealer_admin', 'super_admin')),
  account_id uuid references accounts(id) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint portal_users_account_role_chk check (
    (role = 'super_admin' and account_id is null)
    or (role = 'dealer_admin' and account_id is not null)
  )
);

create index if not exists portal_users_account_idx on portal_users(account_id);

create table if not exists auth_sessions (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  user_id uuid not null references portal_users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists auth_sessions_token_idx on auth_sessions(token);
create index if not exists auth_sessions_user_idx on auth_sessions(user_id);
