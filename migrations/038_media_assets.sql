-- Centralized media registry for every uploaded file (S3-compatible object storage or local disk).
-- One row per stored object. Tenant isolation: tenant_id + object keys under
-- sambhaal/tenants/<tenant-slug>/... Visibility decides whether /media/a/<id>/... serves it without login.
-- Existing columns (listings.images, listings.video_url, microsite_settings.logo_url, banner_images…)
-- keep holding URLs, so current pages render unchanged; those URLs point at /media/a/<id>/<name>.

create table if not exists media_assets (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references accounts(id) on delete cascade,
  module text not null
    check (module in ('properties','microsites','agents','company','users','campaigns','whatsapp','general')),
  entity_type text,
  entity_id text,
  -- What the file is for inside the module: cover, gallery, floor_plan, document, video, logo, favicon,
  -- banner, banner_mobile, gallery, project, amenity, testimonial, about, profile, image, attachment, brochure…
  role text not null default 'general',
  sort_order int not null default 0,
  storage_driver text not null default 'local' check (storage_driver in ('local','s3')),
  bucket text,
  object_key text not null,
  thumbnail_key text,
  original_filename text,
  mime_type text not null,
  file_size bigint not null default 0,
  width int,
  height int,
  checksum_sha256 text,
  visibility text not null default 'private' check (visibility in ('public','private')),
  status text not null default 'pending' check (status in ('pending','ready','deleted','failed')),
  uploaded_by text,
  -- Where the file lived before (migration utility); kept for rollback.
  legacy_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create unique index if not exists media_assets_object_key_uidx on media_assets (storage_driver, object_key);
create index if not exists media_assets_tenant_idx on media_assets (tenant_id, created_at desc);
create index if not exists media_assets_tenant_module_idx on media_assets (tenant_id, module);
create index if not exists media_assets_entity_idx on media_assets (tenant_id, entity_type, entity_id, role, sort_order);
create index if not exists media_assets_entity_id_idx on media_assets (entity_id);
create index if not exists media_assets_pending_idx on media_assets (status, created_at) where status = 'pending';
create index if not exists media_assets_legacy_url_idx on media_assets (tenant_id, legacy_url) where legacy_url is not null;

-- Favicon for the dealer microsite (logo + banners already exist on microsite_settings).
alter table microsite_settings add column if not exists favicon_url text;
