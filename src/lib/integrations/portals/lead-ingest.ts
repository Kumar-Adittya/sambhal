import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { computeLeadScore } from "@/lib/scoring";
import { getPortalAdapter } from "./registry";
import type { PortalCode } from "./types";
import { isPortalCode } from "./types";

export type LeadIngestChannel = "webhook" | "email" | "api";

export type IngestPortalLeadInput = {
  portalCode: PortalCode;
  payload: Record<string, unknown>;
  headers?: Record<string, string>;
  accountIdHint?: string | null;
  accountSlugHint?: string | null;
  channel?: LeadIngestChannel;
};

async function writeSyncLog(input: {
  accountId: string;
  portalCode: PortalCode;
  portalListingId?: string | null;
  listingId?: string | null;
  action: string;
  status: "success" | "failed" | "demo" | "pending";
  requestMeta?: Record<string, unknown>;
  responseMeta?: Record<string, unknown>;
  errorMessage?: string | null;
}) {
  await sql(
    `insert into portal_sync_logs
      (account_id, portal_code, portal_listing_id, listing_id, action, status, request_meta, response_meta, error_message)
     values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9)`,
    [
      input.accountId,
      input.portalCode,
      input.portalListingId ?? null,
      input.listingId ?? null,
      input.action,
      input.status,
      JSON.stringify(input.requestMeta ?? {}),
      JSON.stringify(input.responseMeta ?? {}),
      input.errorMessage ?? null,
    ],
  );
}

async function resolveAccountId(input: {
  accountIdHint?: string | null;
  accountSlugHint?: string | null;
}): Promise<string | null> {
  if (input.accountIdHint) {
    const row = await sqlOne<{ id: string }>(`select id from accounts where id = $1`, [
      input.accountIdHint,
    ]);
    return row?.id ?? null;
  }
  if (input.accountSlugHint) {
    const row = await sqlOne<{ id: string }>(
      `select id from accounts where slug = $1`,
      [input.accountSlugHint.trim().toLowerCase()],
    );
    return row?.id ?? null;
  }
  return null;
}

/**
 * Centralized portal lead ingest for webhook / authorized email / API fallbacks.
 * Never trusts client tenant IDs without verifying the account exists.
 */
export async function ingestPortalLead(input: IngestPortalLeadInput) {
  await ensureSeeded();
  if (!isPortalCode(input.portalCode)) {
    return { ok: false as const, error: "invalid_portal" };
  }

  const channel: LeadIngestChannel = input.channel || "webhook";
  const adapter = getPortalAdapter(input.portalCode);

  if (channel === "webhook" && !adapter.capabilities.webhookLeads) {
    // Still accept if email/api fallbacks are enabled for this portal.
    if (!adapter.capabilities.emailLeads && !adapter.capabilities.apiLeads) {
      return { ok: false as const, error: "webhook_unsupported" };
    }
  }

  const normalized = adapter.normalizeLead(input.payload);
  const eventId = normalized?.externalLeadId
    ? `${input.portalCode}:${normalized.externalLeadId}`
    : String(input.payload.event_id || input.payload.id || "").trim() || null;

  if (eventId) {
    const dup = await sqlOne<{ id: string; lead_id: string | null }>(
      `select id, lead_id from portal_webhook_events
       where portal_code=$1 and event_id=$2`,
      [input.portalCode, eventId],
    );
    if (dup) {
      return {
        ok: true as const,
        duplicate: true,
        eventId: dup.id,
        leadId: dup.lead_id,
        channel,
      };
    }
  }

  let accountId = await resolveAccountId({
    accountIdHint: input.accountIdHint,
    accountSlugHint: input.accountSlugHint,
  });

  const event = await sqlOne<{ id: string }>(
    `insert into portal_webhook_events
      (account_id, portal_code, event_id, payload, headers_meta, processing_status)
     values ($1,$2,$3,$4::jsonb,$5::jsonb,'received')
     returning id`,
    [
      accountId,
      input.portalCode,
      eventId,
      JSON.stringify({ ...input.payload, _ingest_channel: channel }),
      JSON.stringify(input.headers ?? {}),
    ],
  );

  if (!normalized) {
    await sql(
      `update portal_webhook_events set processing_status='failed', error_message=$2, processed_at=now()
       where id=$1`,
      [event?.id, "Unable to normalize portal payload"],
    );
    return { ok: false as const, error: "normalize_failed", eventId: event?.id, channel };
  }

  let portalListingId: string | null = null;
  let listingId: string | null = null;

  if (normalized.externalListingId) {
    if (accountId) {
      const mapped = await sqlOne<{
        id: string;
        account_id: string;
        listing_id: string;
      }>(
        `select id, account_id, listing_id from portal_listings
         where portal_code=$1 and external_listing_id=$2 and account_id=$3
         limit 1`,
        [input.portalCode, normalized.externalListingId, accountId],
      );
      if (mapped) {
        portalListingId = mapped.id;
        listingId = mapped.listing_id;
      }
    } else {
      // Unique external listing match only — refuse ambiguous cross-tenant hits.
      const matches = await sql<{
        id: string;
        account_id: string;
        listing_id: string;
      }>(
        `select id, account_id, listing_id from portal_listings
         where portal_code=$1 and external_listing_id=$2`,
        [input.portalCode, normalized.externalListingId],
      );
      if (matches.length === 1) {
        accountId = matches[0].account_id;
        portalListingId = matches[0].id;
        listingId = matches[0].listing_id;
      } else if (matches.length > 1) {
        await sql(
          `update portal_webhook_events set processing_status='failed', error_message=$2, processed_at=now()
           where id=$1`,
          [event?.id, "Ambiguous external listing across tenants"],
        );
        return { ok: false as const, error: "account_ambiguous", eventId: event?.id, channel };
      }
    }
  }

  if (!accountId) {
    await sql(
      `update portal_webhook_events set processing_status='failed', error_message=$2, processed_at=now()
       where id=$1`,
      [event?.id, "account_id could not be resolved securely"],
    );
    return { ok: false as const, error: "account_unresolved", eventId: event?.id, channel };
  }

  if (listingId) {
    const owned = await sqlOne<{ id: string }>(
      `select id from listings where id=$1 and account_id=$2`,
      [listingId, accountId],
    );
    if (!owned) {
      listingId = null;
      portalListingId = null;
    }
  }

  const mobile = normalized.mobile;
  const prior = await sqlOne<{ id: string }>(
    `select id from leads
     where account_id=$1 and mobile=$2
     order by created_at desc limit 1`,
    [accountId, mobile],
  );

  const existingExternal = await sqlOne<{ id: string }>(
    `select id from leads where account_id=$1 and external_lead_id=$2 and source=$3`,
    [accountId, normalized.externalLeadId, input.portalCode],
  );
  if (existingExternal) {
    await sql(
      `update portal_webhook_events
       set account_id=$2, processing_status='duplicate', lead_id=$3, processed_at=now()
       where id=$1`,
      [event?.id, accountId, existingExternal.id],
    );
    return {
      ok: true as const,
      duplicate: true,
      eventId: event?.id,
      leadId: existingExternal.id,
      accountId,
      channel,
    };
  }

  const listing = listingId
    ? await sqlOne<{ id: string; price: number; locality: string; city: string }>(
        `select id, price, locality, city from listings where id=$1 and account_id=$2`,
        [listingId, accountId],
      )
    : null;

  const scored = computeLeadScore({
    lead: {
      budget_min: null,
      budget_max: normalized.budgetMax ?? null,
      preferred_location: normalized.preferredLocation ?? null,
      intent: normalized.intent ?? null,
    },
    listing,
    flags: { repeatEnquiry: Boolean(prior?.id) },
  });

  const lead = await sqlOne<{ id: string }>(
    `insert into leads (
      account_id, name, mobile, whatsapp_number, email, preferred_location, budget_max,
      intent, message, listing_id, source, status, priority, score, score_label,
      score_explanation, consent, duplicate_of, external_lead_id, portal_listing_id
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'new',$12,$13,$14,$15,true,$16,$17,$18)
    returning id`,
    [
      accountId,
      normalized.name,
      mobile,
      mobile,
      normalized.email ?? null,
      normalized.preferredLocation ?? null,
      normalized.budgetMax ?? null,
      normalized.intent && ["buy", "rent", "lease", "sell"].includes(normalized.intent)
        ? normalized.intent
        : null,
      [channel !== "webhook" ? `[${channel}]` : null, normalized.message]
        .filter(Boolean)
        .join(" ") || null,
      listing?.id ?? null,
      input.portalCode,
      scored.score_label === "hot" ? "high" : scored.score_label === "warm" ? "medium" : "low",
      scored.score,
      scored.score_label,
      scored.score_explanation,
      prior?.id ?? null,
      normalized.externalLeadId,
      portalListingId,
    ],
  );

  if (lead?.id) {
    await sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
       values ($1,$2,'portal_enquiry',$3,$4::jsonb)`,
      [
        accountId,
        lead.id,
        `Lead captured from ${adapter.name} via ${channel}${
          prior?.id ? " (possible duplicate enquiry)" : ""
        }`,
        JSON.stringify({
          portal: input.portalCode,
          channel,
          external_lead_id: normalized.externalLeadId,
          portal_listing_id: portalListingId,
          listing_id: listing?.id ?? null,
        }),
      ],
    );

    // Attribution event for reports
    await sql(
      `insert into website_events (account_id, event_type, path, listing_id, source, meta)
       values ($1,'portal_lead',$2,$3,$4,$5::jsonb)`,
      [
        accountId,
        `/api/webhooks/portals/${input.portalCode}`,
        listing?.id ?? null,
        input.portalCode,
        JSON.stringify({ lead_id: lead.id, channel }),
      ],
    );

    // Trigger existing automation / notification systems
    const prefs = await sqlOne<{ email_leads: boolean; whatsapp_leads: boolean }>(
      `select email_leads, whatsapp_leads from notification_preferences where account_id=$1`,
      [accountId],
    );
    await sql(
      `insert into automation_execution_logs (account_id, status, detail)
       values ($1,'ok',$2)`,
      [
        accountId,
        `Portal lead ingested from ${input.portalCode} via ${channel}: ${lead.id}` +
          (prefs?.email_leads ? " · email notify queued" : "") +
          (prefs?.whatsapp_leads ? " · whatsapp notify queued" : ""),
      ],
    );

    if (prefs?.email_leads || prefs?.whatsapp_leads) {
      await sql(
        `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
         values ($1,$2,'notification',$3,$4::jsonb)`,
        [
          accountId,
          lead.id,
          "Dealer notification queued from portal ingest",
          JSON.stringify({
            email: Boolean(prefs?.email_leads),
            whatsapp: Boolean(prefs?.whatsapp_leads),
            channel,
          }),
        ],
      );
    }
  }

  await sql(
    `update portal_webhook_events
     set account_id=$2, processing_status='processed', lead_id=$3, processed_at=now()
     where id=$1`,
    [event?.id, accountId, lead?.id ?? null],
  );

  await writeSyncLog({
    accountId,
    portalCode: input.portalCode,
    portalListingId,
    listingId,
    action: `lead_ingest_${channel}`,
    status: "success",
    responseMeta: {
      lead_id: lead?.id,
      external_lead_id: normalized.externalLeadId,
      channel,
    },
  });

  return {
    ok: true as const,
    duplicate: false,
    eventId: event?.id,
    leadId: lead?.id,
    accountId,
    channel,
  };
}
