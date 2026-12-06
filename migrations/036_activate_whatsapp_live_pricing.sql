-- Live WhatsApp campaigns require provider_pricing.status = 'active'.
-- Seed rows from 035 are inserted as draft; activate India WhatsApp categories for launch.

update provider_pricing
set status = 'active',
    verified_at = coalesce(verified_at, now()),
    verification_source = coalesce(verification_source, 'migration_036_activate_whatsapp_live')
where channel = 'whatsapp'
  and category in ('utility', 'marketing', 'authentication', 'template')
  and destination = 'IN'
  and coalesce(status, 'draft') in ('draft', 'verified');
