-- Brochure details: the agent's brochure-only fields (charges, deposit, captions, field choices)
-- and any property values changed just for this brochure. Additive and nullable-safe.
alter table brochures add column if not exists details jsonb not null default '{}'::jsonb;
alter table brochures add column if not exists updated_at timestamptz;
