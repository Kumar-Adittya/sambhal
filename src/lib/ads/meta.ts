import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { normalizeLeadSource, normalizeLeadStatus } from "@/lib/crm/lead-statuses";
import { recordConsent } from "@/lib/privacy/consent";
import { getDefaultBrand } from "@/lib/brands";

/** Encrypt-at-rest placeholder — tokens never returned to frontend. */
function encryptSecret(value: string) {
  return Buffer.from(value, "utf8").toString("base64");
}

function hintSecret(value: string) {
  if (value.length < 8) return "****";
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

export async function getMetaConnection(accountId: string) {
  await ensureSeeded();
  const row = await sqlOne<{
    id: string;
    account_id: string;
    brand_id: string | null;
    mode: string;
    connection_status: string;
    meta_business_id: string | null;
    meta_ad_account_id: string | null;
    facebook_page_id: string | null;
    facebook_page_name: string | null;
    instagram_account_id: string | null;
    instagram_account_name: string | null;
    credentials_hint: string | null;
    token_expires_at: string | null;
    last_connection_test_at: string | null;
    last_connection_test_ok: boolean | null;
    last_error: string | null;
  }>(
    `select id, account_id, brand_id, mode, connection_status, meta_business_id,
            meta_ad_account_id, facebook_page_id, facebook_page_name,
            instagram_account_id, instagram_account_name, credentials_hint,
            token_expires_at, last_connection_test_at, last_connection_test_ok, last_error
     from meta_ad_connections where account_id=$1`,
    [accountId],
  );
  return row;
}

export async function upsertMetaConnection(
  accountId: string,
  input: {
    brand_id?: string | null;
    mode?: "demo" | "live";
    meta_business_id?: string | null;
    meta_ad_account_id?: string | null;
    facebook_page_id?: string | null;
    facebook_page_name?: string | null;
    instagram_account_id?: string | null;
    instagram_account_name?: string | null;
    access_token?: string | null;
    token_expires_at?: string | null;
  },
) {
  await ensureSeeded();
  const existing = await getMetaConnection(accountId);
  const enc = input.access_token ? encryptSecret(input.access_token) : null;
  const hint = input.access_token ? hintSecret(input.access_token) : null;

  if (existing) {
    return sqlOne(
      `update meta_ad_connections set
         brand_id=coalesce(nullif($2,'')::uuid, brand_id),
         mode=coalesce(nullif($3,''), mode),
         meta_business_id=coalesce(nullif($4,''), meta_business_id),
         meta_ad_account_id=coalesce(nullif($5,''), meta_ad_account_id),
         facebook_page_id=coalesce(nullif($6,''), facebook_page_id),
         facebook_page_name=coalesce(nullif($7,''), facebook_page_name),
         instagram_account_id=coalesce(nullif($8,''), instagram_account_id),
         instagram_account_name=coalesce(nullif($9,''), instagram_account_name),
         credentials_encrypted=coalesce(nullif($10,''), credentials_encrypted),
         credentials_hint=coalesce(nullif($11,''), credentials_hint),
         token_expires_at=coalesce(nullif($12,'')::timestamptz, token_expires_at),
         connection_status=case
           when nullif($10,'') is not null or facebook_page_id is not null then 'connected'
           else connection_status
         end,
         updated_at=now()
       where account_id=$1::uuid
       returning id, connection_status, mode, facebook_page_name, instagram_account_name, credentials_hint`,
      [
        accountId,
        input.brand_id || "",
        input.mode || "",
        input.meta_business_id || "",
        input.meta_ad_account_id || "",
        input.facebook_page_id || "",
        input.facebook_page_name || "",
        input.instagram_account_id || "",
        input.instagram_account_name || "",
        enc || "",
        hint || "",
        input.token_expires_at || "",
      ],
    );
  }

  return sqlOne(
    `insert into meta_ad_connections (
       account_id, brand_id, mode, meta_business_id, meta_ad_account_id,
       facebook_page_id, facebook_page_name, instagram_account_id, instagram_account_name,
       credentials_encrypted, credentials_hint, token_expires_at, connection_status
     ) values (
       $1::uuid, nullif($2,'')::uuid, $3, nullif($4,''), nullif($5,''),
       nullif($6,''), nullif($7,''), nullif($8,''), nullif($9,''),
       nullif($10,''), nullif($11,''), nullif($12,'')::timestamptz,
       case when nullif($10,'') is not null then 'connected' else 'pending' end)
     returning id, connection_status, mode, facebook_page_name, instagram_account_name, credentials_hint`,
    [
      accountId,
      input.brand_id || "",
      input.mode || "demo",
      input.meta_business_id || "",
      input.meta_ad_account_id || "",
      input.facebook_page_id || "",
      input.facebook_page_name || "",
      input.instagram_account_id || "",
      input.instagram_account_name || "",
      enc || "",
      hint || "",
      input.token_expires_at || "",
    ],
  );
}

export async function testMetaConnection(accountId: string) {
  await ensureSeeded();
  const conn = await sqlOne<{
    id: string;
    mode: string;
    credentials_encrypted: string | null;
    facebook_page_id: string | null;
  }>(
    `select id, mode, credentials_encrypted, facebook_page_id from meta_ad_connections where account_id=$1`,
    [accountId],
  );
  if (!conn) {
    return { ok: false, error: "not_connected" };
  }

  // Live Graph verification only when token present and mode=live; otherwise honest demo test.
  if (conn.mode === "live" && conn.credentials_encrypted && process.env.META_APP_ID) {
    try {
      const token = Buffer.from(conn.credentials_encrypted, "base64").toString("utf8");
      const res = await fetch(
        `https://graph.facebook.com/v21.0/me?access_token=${encodeURIComponent(token)}`,
      );
      const ok = res.ok;
      await sql(
        `update meta_ad_connections set
           last_connection_test_at=now(), last_connection_test_ok=$2,
           connection_status=case when $2 then 'connected' else 'error' end,
           last_error=$3, updated_at=now()
         where id=$1`,
        [conn.id, ok, ok ? null : `graph_http_${res.status}`],
      );
      return { ok, mode: "live" as const };
    } catch (err) {
      await sql(
        `update meta_ad_connections set
           last_connection_test_at=now(), last_connection_test_ok=false,
           connection_status='error', last_error=$2, updated_at=now()
         where id=$1`,
        [conn.id, String(err)],
      );
      return { ok: false, error: String(err), mode: "live" as const };
    }
  }

  const ok = Boolean(conn.credentials_encrypted || conn.facebook_page_id);
  await sql(
    `update meta_ad_connections set
       last_connection_test_at=now(), last_connection_test_ok=$2,
       connection_status=case when $2 then 'connected' else 'pending' end,
       last_error=$3, updated_at=now()
     where id=$1`,
    [conn.id, ok, ok ? null : "missing_token_or_page"],
  );
  return {
    ok,
    mode: "demo" as const,
    note: "Demo connection test — Meta Graph not called without live credentials.",
  };
}

export async function listMetaCampaigns(accountId: string) {
  await ensureSeeded();
  return sql<{
    id: string;
    name: string;
    status: string;
    objective: string | null;
    daily_budget: number | null;
    lifetime_budget: number | null;
    currency: string | null;
    spend_to_date: number | null;
    leads_count: number | null;
    performance: Record<string, unknown> | null;
    demo: boolean;
    external_campaign_id: string | null;
    listing_id: string | null;
    project_id: string | null;
    brand_id: string | null;
    last_synced_at: string | null;
    created_at: string;
  }>(
    `select id, name, status, objective, daily_budget, lifetime_budget, currency,
            spend_to_date, leads_count, performance, demo, external_campaign_id,
            listing_id, project_id, brand_id, last_synced_at, created_at
     from meta_ad_campaigns where account_id=$1
     order by created_at desc`,
    [accountId],
  );
}

export async function createMetaCampaign(
  accountId: string,
  input: {
    name: string;
    objective?: string;
    daily_budget?: number | null;
    listing_id?: string | null;
    project_id?: string | null;
    brand_id?: string | null;
  },
) {
  await ensureSeeded();
  let conn = await getMetaConnection(accountId);
  if (!conn) {
    await upsertMetaConnection(accountId, { mode: "demo" });
    conn = await getMetaConnection(accountId);
  }
  if (!conn) throw new Error("connection_required");

  const brand = input.brand_id || (await getDefaultBrand(accountId))?.id;

  return sqlOne(
    `insert into meta_ad_campaigns (
       account_id, connection_id, brand_id, listing_id, project_id,
       name, status, objective, daily_budget, demo
     ) values ($1,$2,$3,$4,$5,$6,'draft',$7,$8,true)
     returning *`,
    [
      accountId,
      conn.id,
      brand ?? null,
      input.listing_id ?? null,
      input.project_id ?? null,
      input.name.trim(),
      input.objective || "LEAD_GENERATION",
      input.daily_budget ?? null,
    ],
  );
}

/**
 * Ingest a Meta lead form payload into CRM with source attribution.
 * Never trusts payload account_id — caller supplies verified accountId.
 */
export async function ingestMetaAdLead(input: {
  accountId: string;
  payload: Record<string, unknown>;
  campaignId?: string | null;
  connectionId?: string | null;
}) {
  await ensureSeeded();
  const externalId = String(
    input.payload.leadgen_id || input.payload.id || input.payload.external_lead_id || "",
  ).trim();

  if (externalId) {
    const dup = await sqlOne(
      `select id, lead_id from meta_ad_lead_events
       where account_id=$1 and external_lead_id=$2`,
      [input.accountId, externalId],
    );
    if (dup) {
      return { ok: true as const, duplicate: true as const, lead_id: (dup as { lead_id: string }).lead_id };
    }
  }

  const event = await sqlOne<{ id: string }>(
    `insert into meta_ad_lead_events
       (account_id, campaign_id, connection_id, external_lead_id, payload, processing_status)
     values (
       $1::uuid,
       nullif($2,'')::uuid,
       nullif($3,'')::uuid,
       nullif($4,''),
       $5::jsonb,
       'received'
     )
     returning id`,
    [
      input.accountId,
      input.campaignId || "",
      input.connectionId || "",
      externalId || "",
      JSON.stringify(input.payload),
    ],
  );

  const fieldData = (input.payload.field_data || input.payload.fields || {}) as
    | Record<string, unknown>
    | Array<{ name: string; values: string[] }>;

  const pick = (keys: string[]) => {
    if (Array.isArray(fieldData)) {
      for (const k of keys) {
        const hit = fieldData.find((f) => f.name?.toLowerCase() === k);
        if (hit?.values?.[0]) return hit.values[0];
      }
      return "";
    }
    for (const k of keys) {
      const v = fieldData[k] ?? input.payload[k];
      if (v != null && String(v).trim()) return String(v).trim();
    }
    return "";
  };

  const name = pick(["full_name", "name", "full name"]) || "Meta Lead";
  const mobile = pick(["phone_number", "phone", "mobile", "wa_id"]).replace(/\D/g, "");
  const email = pick(["email"]) || null;

  if (mobile.length < 10) {
    await sql(
      `update meta_ad_lead_events set processing_status='failed', error_message='missing_phone', processed_at=now()
       where id=$1`,
      [event?.id],
    );
    return { ok: false as const, error: "missing_phone" };
  }

  const brand = await getDefaultBrand(input.accountId);
  const source = normalizeLeadSource("meta_ads");
  const status = normalizeLeadStatus("new");

  // Do not write meta_ad_campaigns.id into leads.campaign_id (FK → marketing_campaigns).
  const sourceDetail = [
    input.campaignId ? `meta_campaign:${input.campaignId}` : null,
    String(input.payload.form_id || input.payload.ad_id || "meta_lead_form"),
  ]
    .filter(Boolean)
    .join("|");

  const lead = await sqlOne<{ id: string }>(
    `insert into leads (
       account_id, name, mobile, whatsapp_number, email, source, source_channel,
       source_detail, status, priority, consent, whatsapp_consent, brand_id,
       external_lead_id
     ) values (
       $1,$2,$3,$3,$4,$5,'meta_ads',$6,$7,'medium',true,false,$8,$9
     )
     returning id`,
    [
      input.accountId,
      name,
      mobile,
      email,
      source,
      sourceDetail,
      status,
      brand?.id ?? null,
      externalId || null,
    ],
  );

  if (lead?.id) {
    await sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body)
       values ($1,$2,'created','Lead captured from Meta Ads'),
              ($1,$2,'source_attribution',$3)`,
      [input.accountId, lead.id, `Meta campaign ${input.campaignId || "unknown"}`],
    );

    await recordConsent({
      accountId: input.accountId,
      leadId: lead.id,
      mobile,
      email,
      purpose: "property_enquiry",
      channel: "meta_ads",
      granted: true,
      source: "meta_lead_form",
    });

    if (input.campaignId) {
      await sql(
        `update meta_ad_campaigns set leads_count=leads_count+1, updated_at=now() where id=$1 and account_id=$2`,
        [input.campaignId, input.accountId],
      );
    }
  }

  await sql(
    `update meta_ad_lead_events set
       processing_status='processed', lead_id=$2, processed_at=now()
     where id=$1`,
    [event?.id, lead?.id ?? null],
  );

  return { ok: true as const, duplicate: false as const, lead_id: lead?.id };
}
