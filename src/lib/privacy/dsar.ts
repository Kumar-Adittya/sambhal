/**
 * DPDP / DSAR operational helpers (access, export, erasure scaffolding).
 * Legal review and human approval remain required before production erasure.
 */
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { logInfo } from "@/lib/observability/logger";

export async function findSubjectLeads(accountId: string, mobile: string) {
  await ensureSeeded();
  const digits = mobile.replace(/\D/g, "");
  return sql<{
    id: string;
    name: string;
    mobile: string;
    email: string | null;
    status: string;
    created_at: string;
  }>(
    `select id, name, mobile, email, status, created_at::text
     from leads
     where account_id=$1 and regexp_replace(mobile, '\\D', '', 'g') = $2
     order by created_at desc`,
    [accountId, digits],
  );
}

/** Package personal data for a subject within one tenant (access / portability). */
export async function exportSubjectData(accountId: string, mobile: string) {
  await ensureSeeded();
  const digits = mobile.replace(/\D/g, "");
  const leads = await findSubjectLeads(accountId, digits);
  const leadIds = leads.map((l) => l.id);

  const [consents, preferences, optOuts, activities] = await Promise.all([
    sql(
      `select id, purpose, channel, granted, source, policy_version, created_at::text, lead_id
       from consent_records
       where account_id=$1 and regexp_replace(coalesce(subject_mobile,''), '\\D', '', 'g') = $2
       order by created_at desc`,
      [accountId, digits],
    ),
    sqlOne(
      `select * from communication_preferences
       where account_id=$1 and regexp_replace(mobile, '\\D', '', 'g') = $2`,
      [accountId, digits],
    ),
    sql(
      `select wa_id, reason, created_at::text from wa_opt_outs
       where account_id=$1 and regexp_replace(wa_id, '\\D', '', 'g') = $2`,
      [accountId, digits],
    ),
    leadIds.length
      ? sql(
          `select lead_id, activity_type, body, created_at::text
           from lead_activities
           where account_id=$1 and lead_id = any($2::uuid[])
           order by created_at desc
           limit 500`,
          [accountId, leadIds],
        )
      : Promise.resolve([]),
  ]);

  await sql(
    `insert into privacy_audit_logs (account_id, action, entity_type, entity_id, detail)
     values ($1::uuid,'dsar_export','subject',$2,$3::jsonb)`,
    [
      accountId,
      digits.slice(-4),
      JSON.stringify({ lead_count: leads.length, purpose: "access_portability" }),
    ],
  );

  logInfo("privacy.dsar_export", { account_id: accountId, lead_count: leads.length });

  return {
    exported_at: new Date().toISOString(),
    account_id: accountId,
    subject_mobile_last4: digits.slice(-4),
    leads,
    consent_records: consents,
    communication_preferences: preferences,
    wa_opt_outs: optOuts,
    lead_activities: activities,
  };
}

/**
 * Soft-erasure: redact PII on leads, retain consent/audit history.
 * Does not hard-delete consent rows (retention for dispute). Requires operator confirmation.
 */
export async function eraseSubjectData(input: {
  accountId: string;
  mobile: string;
  actorUserId?: string | null;
  confirm: boolean;
}) {
  if (!input.confirm) {
    return { ok: false as const, error: "confirm_required" };
  }
  await ensureSeeded();
  const digits = input.mobile.replace(/\D/g, "");
  const leads = await findSubjectLeads(input.accountId, digits);

  for (const lead of leads) {
    await sql(
      `update leads set
         name = 'REDACTED',
         mobile = '0000000000',
         whatsapp_number = null,
         email = null,
         message = null,
         preferred_location = null,
         updated_at = now()
       where account_id=$1 and id=$2`,
      [input.accountId, lead.id],
    );
  }

  await sql(
    `update communication_preferences set
       email = null,
       whatsapp_opt_in = false,
       email_opt_in = false,
       ads_opt_in = false,
       sms_opt_in = false,
       updated_at = now()
     where account_id=$1 and regexp_replace(mobile, '\\D', '', 'g') = $2`,
    [input.accountId, digits],
  );

  await sql(
    `insert into privacy_audit_logs (account_id, action, entity_type, entity_id, detail, actor_user_id)
     values ($1::uuid,'dsar_erasure','subject',$2,$3::jsonb,nullif($4,'')::uuid)`,
    [
      input.accountId,
      digits.slice(-4),
      JSON.stringify({ leads_redacted: leads.length }),
      input.actorUserId || "",
    ],
  );

  logInfo("privacy.dsar_erasure", {
    account_id: input.accountId,
    leads_redacted: leads.length,
  });

  return { ok: true as const, leads_redacted: leads.length };
}
