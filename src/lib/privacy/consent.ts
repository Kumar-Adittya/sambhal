import { ensureSeeded, sql, sqlOne } from "@/lib/db";

export type ConsentChannel =
  | "website"
  | "whatsapp"
  | "meta_ads"
  | "phone"
  | "email"
  | "portal"
  | "manual"
  | "other"
  | "sms";

export async function recordConsent(input: {
  accountId: string;
  leadId?: string | null;
  mobile?: string | null;
  email?: string | null;
  purpose: string;
  channel: ConsentChannel;
  granted: boolean;
  source?: string;
  policyVersion?: string;
  meta?: Record<string, unknown>;
  actorUserId?: string | null;
}) {
  await ensureSeeded();
  const row = await sqlOne<{ id: string }>(
    `insert into consent_records (
       account_id, lead_id, subject_mobile, subject_email, purpose, channel,
       granted, source, policy_version, meta
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)
     returning id`,
    [
      input.accountId,
      input.leadId ?? null,
      input.mobile ?? null,
      input.email ?? null,
      input.purpose,
      input.channel,
      input.granted,
      input.source ?? null,
      input.policyVersion ?? "v1",
      JSON.stringify(input.meta || {}),
    ],
  );

  if (input.mobile) {
    await sql(
      `insert into communication_preferences (
         account_id, lead_id, mobile, email, whatsapp_opt_in, email_opt_in, ads_opt_in, sms_opt_in
       ) values ($1::uuid, nullif($2,'')::uuid, $3, nullif($4,''), $5, $6, $7, $9)
       on conflict (account_id, mobile) do update set
         lead_id=coalesce(excluded.lead_id, communication_preferences.lead_id),
         email=coalesce(excluded.email, communication_preferences.email),
         whatsapp_opt_in=case when $8='whatsapp' then $5 else communication_preferences.whatsapp_opt_in end,
         email_opt_in=case when $8='email' then $6 else communication_preferences.email_opt_in end,
         ads_opt_in=case when $8='meta_ads' then $7 else communication_preferences.ads_opt_in end,
         sms_opt_in=case when $8='sms' then $9 else communication_preferences.sms_opt_in end,
         updated_at=now()`,
      [
        input.accountId,
        input.leadId || "",
        input.mobile,
        input.email || "",
        input.channel === "whatsapp" ? input.granted : false,
        input.channel === "email" ? input.granted : false,
        input.channel === "meta_ads" ? input.granted : false,
        input.channel,
        input.channel === "sms" ? input.granted : false,
      ],
    );
  }

  if (input.leadId && (input.channel === "sms" || input.channel === "email")) {
    await sql(
      `update leads set
         sms_consent = case when $3 = 'sms' then $4 else sms_consent end,
         email_consent = case when $3 = 'email' then $4 else email_consent end,
         updated_at = now()
       where account_id = $1 and id = $2`,
      [input.accountId, input.leadId, input.channel, input.granted],
    );
  }

  await sql(
    `insert into privacy_audit_logs (account_id, action, entity_type, entity_id, detail, actor_user_id)
     values ($1::uuid,'consent_recorded','consent_record',$2,$3::jsonb,nullif($4,'')::uuid)`,
    [
      input.accountId,
      row?.id || "",
      JSON.stringify({
        purpose: input.purpose,
        channel: input.channel,
        granted: input.granted,
        lead_id: input.leadId,
      }),
      input.actorUserId || "",
    ],
  );

  return row;
}

export async function recordOptOut(input: {
  accountId: string;
  mobile: string;
  channel?: ConsentChannel;
  reason?: string;
  leadId?: string | null;
}) {
  await ensureSeeded();
  await recordConsent({
    accountId: input.accountId,
    leadId: input.leadId,
    mobile: input.mobile,
    purpose: "marketing_communication",
    channel: input.channel || "whatsapp",
    granted: false,
    source: "opt_out",
    meta: { reason: input.reason },
  });

  const waId = input.mobile.replace(/\D/g, "");
  await sql(
    `insert into wa_opt_outs (account_id, wa_id, reason)
     values ($1,$2,$3)
     on conflict (account_id, wa_id) do update set reason=excluded.reason`,
    [input.accountId, waId, input.reason || "user_opt_out"],
  );
}

export async function getConsentHistory(accountId: string, leadId: string) {
  await ensureSeeded();
  return sql(
    `select id, purpose, channel, granted, source, policy_version, created_at, meta
     from consent_records where account_id=$1 and lead_id=$2
     order by created_at desc`,
    [accountId, leadId],
  );
}

export async function ensureRetentionPolicy(accountId: string) {
  await ensureSeeded();
  await sql(
    `insert into data_retention_policies (account_id)
     values ($1)
     on conflict (account_id) do nothing`,
    [accountId],
  );
  return sqlOne(
    `select * from data_retention_policies where account_id=$1`,
    [accountId],
  );
}
