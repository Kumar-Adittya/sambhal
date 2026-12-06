import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { isDemoBootstrapAllowed } from "@/lib/security/demo-bootstrap";

/**
 * Demo/local only: map internal WhatsApp campaign templates onto approved
 * wa_message_templates rows so scheduled blasts can resolve without Meta sync.
 * Also grants channel consents on demo leads so seed audiences are sendable.
 * Never runs on production-like hosts unless ALLOW_DEMO_SEED is explicitly on.
 */
export async function ensureDemoWaTemplatesForAccount(accountId: string) {
  if (!isDemoBootstrapAllowed()) return { ensured: 0 };
  await ensureSeeded();
  const account = await sqlOne<{ is_demo: boolean | null }>(
    `select is_demo from accounts where id=$1`,
    [accountId],
  );
  if (!account?.is_demo) return { ensured: 0 };

  await sql(
    `update leads set
       whatsapp_consent = true,
       sms_consent = coalesce(sms_consent, true),
       email_consent = coalesce(email_consent, true),
       consent = true
     where account_id=$1`,
    [accountId],
  );

  const templates = await sql<{
    id: string;
    name: string;
    body: string | null;
  }>(
    `select id, name, body
     from campaign_message_templates
     where account_id=$1 and channel='whatsapp' and active=true`,
    [accountId],
  );

  let ensured = 0;
  for (const tpl of templates) {
    const name = tpl.name.trim();
    if (!name) continue;
    await sql(
      `insert into wa_message_templates
         (account_id, name, language, category, status, body_preview, components, synced_at, updated_at)
       values ($1,$2,'en','MARKETING','approved',$3,'[]'::jsonb,now(),now())
       on conflict (account_id, name, language) do update set
         status = 'approved',
         body_preview = coalesce(excluded.body_preview, wa_message_templates.body_preview),
         updated_at = now()`,
      [accountId, name, tpl.body?.slice(0, 500) || null],
    );
    await sql(
      `update campaign_message_templates
       set meta_template_name = coalesce(nullif(meta_template_name, ''), $3),
           meta_template_language = coalesce(nullif(meta_template_language, ''), 'en'),
           updated_at = now()
       where account_id=$1 and id=$2`,
      [accountId, tpl.id, name],
    );
    ensured += 1;
  }
  return { ensured };
}
