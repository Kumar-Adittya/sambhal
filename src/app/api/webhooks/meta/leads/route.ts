import { NextResponse } from "next/server";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { ingestMetaAdLead } from "@/lib/ads/meta";
import { verifyMetaWebhookSignature } from "@/lib/ads/oauth";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { clientIp } from "@/lib/security/rate-limit";

export const runtime = "nodejs";

/**
 * Public Meta Lead Ads webhook.
 * Resolves tenant from page_id → meta_ad_assets (selected pages) or
 * meta_ad_connections.facebook_page_id. Never trusts payload account_id.
 * Verifies X-Hub-Signature-256 when META_APP_SECRET is configured.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  const expected =
    process.env.META_LEAD_WEBHOOK_VERIFY_TOKEN?.trim() ||
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN?.trim();

  if (mode === "subscribe" && token && expected && token === expected && challenge) {
    return new NextResponse(challenge, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  }
  return NextResponse.json({ error: "verification_failed" }, { status: 403 });
}

type MetaLeadWebhook = {
  object?: string;
  entry?: {
    id?: string;
    changes?: {
      field?: string;
      value?: {
        page_id?: string;
        form_id?: string;
        leadgen_id?: string;
        ad_id?: string;
        adgroup_id?: string;
        campaign_id?: string;
        created_time?: number;
        field_data?: { name: string; values: string[] }[];
      };
    }[];
  }[];
};

async function resolveConnectionByPage(pageId: string) {
  const fromAsset = await sqlOne<{ connection_id: string; account_id: string }>(
    `select a.connection_id, a.account_id
     from meta_ad_assets a
     where a.asset_type='page' and a.external_id=$1 and a.selected=true
     limit 1`,
    [pageId],
  );
  if (fromAsset) {
    return { id: fromAsset.connection_id, account_id: fromAsset.account_id };
  }
  return sqlOne<{ id: string; account_id: string }>(
    `select id, account_id from meta_ad_connections where facebook_page_id=$1`,
    [pageId],
  );
}

export async function POST(request: Request) {
  await ensureSeeded();
  const limited = enforceRateLimit(
    request,
    "webhook",
    `meta-leads:${clientIp(request)}`,
  );
  if (limited) return limited;

  const rawBody = await request.text();
  const signature = request.headers.get("x-hub-signature-256");
  const secretConfigured = Boolean(
    process.env.META_APP_SECRET?.trim() || process.env.FACEBOOK_APP_SECRET?.trim(),
  );

  // When app secret is present, require a valid signature (production hardening).
  // Local/demo without secret still accepts payloads so demo CRM attribution keeps working.
  if (secretConfigured) {
    if (!verifyMetaWebhookSignature(rawBody, signature)) {
      return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
    }
  }

  let body: MetaLeadWebhook;
  try {
    body = JSON.parse(rawBody) as MetaLeadWebhook;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const results: unknown[] = [];

  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      if (change.field && change.field !== "leadgen") continue;
      const value = change.value;
      if (!value?.page_id && !value?.leadgen_id) continue;

      const pageId = value.page_id || entry.id;
      const conn = pageId ? await resolveConnectionByPage(pageId) : null;

      if (!conn) {
        results.push({ skipped: true, reason: "unknown_page", page_id: pageId });
        continue;
      }

      const payload = {
        id: value.leadgen_id,
        leadgen_id: value.leadgen_id,
        form_id: value.form_id,
        ad_id: value.ad_id,
        adgroup_id: value.adgroup_id,
        adset_id: value.adgroup_id,
        campaign_id: value.campaign_id,
        page_id: pageId,
        created_time: value.created_time,
        field_data: value.field_data || [],
      };

      if (value.field_data?.length) {
        const ingested = await ingestMetaAdLead({
          accountId: conn.account_id,
          connectionId: conn.id,
          payload,
        });
        results.push(ingested);
        continue;
      }

      // Queue event for later Graph fetch — do not invent contact fields
      const externalId = value.leadgen_id || "";
      if (externalId) {
        const dup = await sqlOne(
          `select id from meta_ad_lead_events
           where account_id=$1 and external_lead_id=$2`,
          [conn.account_id, externalId],
        );
        if (dup) {
          results.push({ ok: true, duplicate: true, queued: true });
          continue;
        }
      }

      await sql(
        `insert into meta_ad_lead_events
           (account_id, connection_id, external_lead_id, payload, processing_status)
         values ($1::uuid,$2::uuid,nullif($3,''),$4::jsonb,'received')`,
        [conn.account_id, conn.id, externalId, JSON.stringify(payload)],
      );
      results.push({
        ok: true,
        queued: true,
        note: "Lead event stored; Graph field fetch requires live Meta token.",
      });
    }
  }

  return NextResponse.json({ ok: true, results });
}
