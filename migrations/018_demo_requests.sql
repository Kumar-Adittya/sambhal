-- Demo requests from the public marketing site ("Book a demo").
-- Platform-level (not tenant) data: read by super admins at /admin/demo-requests.
create table if not exists demo_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  agency_name text,
  city text,
  source_path text,
  status text not null default 'new'
    check (status in ('new','contacted','scheduled','closed')),
  created_at timestamptz not null default now(),
  constraint demo_requests_contact_check check (phone is not null or email is not null)
);

create index if not exists demo_requests_created_idx on demo_requests (created_at desc);
