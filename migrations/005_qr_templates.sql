-- QR poster templates + scan-friendly metadata
alter table property_qr_codes
  add column if not exists template_id text not null default 'classic';

alter table property_qr_codes
  drop constraint if exists property_qr_codes_template_id_check;

alter table property_qr_codes
  add constraint property_qr_codes_template_id_check
  check (template_id in ('classic', 'board', 'card'));

comment on column property_qr_codes.template_id is
  'Poster layout: classic | board | card';
