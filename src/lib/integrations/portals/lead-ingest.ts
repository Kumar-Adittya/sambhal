import { fireAutomationTrigger, processAutomationJobs } from "@/lib/automations/engine";
import { isWelcomeEligibleSource } from "@/lib/automations/welcome";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getDefaultBrand } from "@/lib/brands";
import { normalizeLeadSource } from "@/lib/crm/lead-statuses";
import { recordConsent } from "@/lib/privacy/consent";
import { assignLeadOwner } from "./lead-assignment";
import { getPortalAdapter } from "./registry";
import type { PortalCode } from "./types";
import { isPortalCode } from "./types";

export type LeadIngestChannel = "webhook" | "email" | "api";

/** Common normalized lead shape (mapped to Sambhal CRM columns). */
export type NormalizedCrmLead = {
  account_id: string;
  source: string;
  external_lead_id: string;
  customer_name: string;
  phone: string;
  email: string | null;
  property_external_id: string | null;
  message: string | null;
  status: "new";
  listing_id: string | null;
  portal_listing_id: string | null;
  preferred_location: string | null;
  budget_max: number | null;
  intent: string | null;
};

export type IngestPortalLeadInput = {
  portalCode: PortalCode;
  payload: Record<string, unknown>;
  headers?: Record<string, string>;
  accountIdHint?: string | null;
  accountSlugHint?: string | null;
  channel?: LeadIngestChannel;
  /** When processing an already-stored webhook event via job worker. */
  existingEventId?: string | null;
  skipEventInsert?: boolean;
  demoLabel?: boolean;
};

function normalizePhone(value: string) {
  const digits = value.replace(/\D/g, "");
  // Indian mobiles: compare on last 10 digits when country code is present.
  if (digits.length >= 12 && digits.startsWith("91")) return digits.slice(-10);
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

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

async function writeAudit(
  accountId: string,
  action: string,
  entityId: string | null,
  detail: Record<string, unknown>,
) {
  await sql(
    `insert into portal_audit_logs (account_id, action, entity_type, entity_id, detail)
     values ($1,$2,'lead',$3,$4::jsonb)`,
    [accountId, action, entityId, JSON.stringify(detail)],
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
    const row = await sqlOne<{ id: string }>(`select id from accounts where slug = $1`, [
      input.accountSlugHint.trim().toLowerCase(),
    ]);
    return row?.id ?? null;
  }
  return null;
}

async function queueNotifications(input: {
  accountId: string;
  leadId: string;
  portalCode: string;
  channel: string;
  kind: "new_lead" | "assignment" | "repeat_enquiry" | "follow_up";
  detail: string;
}) {
  const prefs = await sqlOne<{ email_leads: boolean; whatsapp_leads: boolean }>(
    `select email_leads, whatsapp_leads from notification_preferences where account_id=$1`,
    [input.accountId],
  );
  await sql(
    `insert into automation_execution_logs (account_id, status, detail)
     values ($1,'ok',$2)`,
    [
      input.accountId,
      `${input.detail}` +
        (prefs?.email_leads ? " · email notify queued" : "") +
        (prefs?.whatsapp_leads ? " · whatsapp notify queued (if authorized)" : ""),
    ],
  );
  await sql(
    `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
     values ($1,$2,'notification',$3,$4::jsonb)`,
    [
      input.accountId,
      input.leadId,
      input.detail,
      JSON.stringify({
        kind: input.kind,
        portal: input.portalCode,
        channel: input.channel,
        email: Boolean(prefs?.email_leads),
        whatsapp: Boolean(prefs?.whatsapp_leads),
      }),
    ],
  );
}

/**
 * Centralized portal lead ingest for webhook / email / API / poll fallbacks.
 * Never trusts unverified account_id from payload bodies.
 */
export async function ingestPortalLead(input: IngestPortalLeadInput) {
  await ensureSeeded();
  if (!isPortalCode(input.portalCode)) {
    return { ok: false as const, error: "invalid_portal" };
  }

  const channel: LeadIngestChannel = input.channel || "webhook";
  const adapter = getPortalAdapter(input.portalCode);
  const demoLabel = Boolean(input.demoLabel || input.payload?._demo);

  if (channel === "webhook" && !adapter.capabilities.webhookLeads) {
    if (!adapter.capabilities.emailLeads && !adapter.capabilities.apiLeads) {
      return { ok: false as const, error: "webhook_unsupported" };
    }
  }

  const normalized = adapter.normalizeLead(input.payload);
  const eventId = normalized?.externalLeadId
    ? `${input.portalCode}:${normalized.externalLeadId}`
    : String(input.payload.event_id || input.payload.id || "").trim() || null;

  if (eventId && !input.skipEventInsert) {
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

  let event: { id: string } | null = null;
  if (input.skipEventInsert && input.existingEventId) {
    event = { id: input.existingEventId };
  } else {
    event = await sqlOne<{ id: string }>(
      `insert into portal_webhook_events
        (account_id, portal_code, event_id, payload, headers_meta, processing_status)
       values ($1,$2,$3,$4::jsonb,$5::jsonb,'received')
       returning id`,
      [
        accountId,
        input.portalCode,
        eventId,
        JSON.stringify({
          ...input.payload,
          _ingest_channel: channel,
          ...(demoLabel ? { _demo: true } : {}),
        }),
        JSON.stringify(input.headers ?? {}),
      ],
    );
  }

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

  const mobile = normalizePhone(normalized.mobile);
  const email = normalized.email ? String(normalized.email).trim().toLowerCase() : null;

  // Exact external lead id → idempotent: keep history on existing lead, do not create another.
  const existingExternal = await sqlOne<{ id: string }>(
    `select id from leads where account_id=$1 and external_lead_id=$2 and source=$3`,
    [accountId, normalized.externalLeadId, input.portalCode],
  );
  if (existingExternal) {
    await sql(
      `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
       values ($1,$2,'repeat_enquiry',$3,$4::jsonb)`,
      [
        accountId,
        existingExternal.id,
        `Repeat portal event for external lead ${normalized.externalLeadId} (not discarded)`,
        JSON.stringify({
          portal: input.portalCode,
          channel,
          event_id: event?.id,
          demo: demoLabel,
        }),
      ],
    );
    await queueNotifications({
      accountId,
      leadId: existingExternal.id,
      portalCode: input.portalCode,
      channel,
      kind: "repeat_enquiry",
      detail: `Repeat enquiry from ${adapter.name}`,
    });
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

  const recentPhones = await sql<{ id: string; mobile: string }>(
    `select id, mobile from leads where account_id=$1 order by created_at desc limit 100`,
    [accountId],
  );
  const priorByPhone =
    recentPhones.find((r) => normalizePhone(r.mobile) === mobile) || null;
  const priorByEmail =
    email
      ? await sqlOne<{ id: string }>(
          `select id from leads
           where account_id=$1 and lower(coalesce(email,''))=$2
           order by created_at desc limit 1`,
          [accountId, email],
        )
      : null;
  const prior = priorByPhone || priorByEmail;
  const repeatEnquiry = Boolean(prior?.id);

  const listing = listingId
    ? await sqlOne<{
        id: string;
        price: number;
        locality: string;
        city: string;
        brand_id: string | null;
        project_id: string | null;
      }>(
        `select id, price, locality, city, brand_id, project_id from listings where id=$1 and account_id=$2`,
        [listingId, accountId],
      )
    : null;

  const assignment = await assignLeadOwner({
    accountId,
    preferredLocation: normalized.preferredLocation ?? listing?.locality ?? null,
    listingId: listing?.id ?? null,
  });

  const followUpAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const messageParts = [
    demoLabel ? "[DEMO]" : null,
    channel !== "webhook" ? `[${channel}]` : null,
    normalized.message,
  ].filter(Boolean);

  const crm: NormalizedCrmLead = {
    account_id: accountId,
    source: input.portalCode,
    external_lead_id: normalized.externalLeadId,
    customer_name: normalized.name,
    phone: mobile,
    email,
    property_external_id: normalized.externalListingId ?? null,
    message: messageParts.join(" ") || null,
    status: "new",
    listing_id: listing?.id ?? null,
    portal_listing_id: portalListingId,
    preferred_location: normalized.preferredLocation ?? null,
    budget_max: normalized.budgetMax ?? null,
    intent:
      normalized.intent && ["buy", "rent", "lease", "sell"].includes(normalized.intent)
        ? normalized.intent
        : null,
  };

  // Portal/microsite opt-in: consent true only when payload indicates WA opt-in or dealer default.
  // Demo ingest keeps consent so welcome automations can be exercised as simulated (not delivered).
  const waConsent =
    input.payload.whatsapp_consent === true ||
    input.payload.whatsapp_consent === "true" ||
    input.payload.consent === true ||
    input.payload.consent === "true" ||
    demoLabel;

  const brandId = listing?.brand_id || (await getDefaultBrand(accountId))?.id || null;
  const source = normalizeLeadSource(crm.source);

  const lead = await sqlOne<{ id: string }>(
    `insert into leads (
      account_id, name, mobile, whatsapp_number, email, preferred_location, budget_max,
      intent, message, listing_id, source, source_channel, status, priority,
      consent, whatsapp_consent, duplicate_of, external_lead_id, portal_listing_id,
      assigned_to_user_id, follow_up_at, brand_id, project_id
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$11,'new','medium',$12,$12,$13,$14,$15,$16,$17,$18,$19)
    returning id`,
    [
      crm.account_id,
      crm.customer_name,
      crm.phone,
      crm.phone,
      crm.email,
      crm.preferred_location,
      crm.budget_max,
      crm.intent,
      crm.message,
      crm.listing_id,
      source,
      waConsent,
      prior?.id ?? null,
      crm.external_lead_id,
      crm.portal_listing_id,
      assignment.userId,
      followUpAt,
      brandId,
      listing?.project_id ?? null,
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
          repeatEnquiry ? " (duplicate enquiry indicator)" : ""
        }${demoLabel ? " · DEMO" : ""}`,
        JSON.stringify({
          portal: input.portalCode,
          channel,
          external_lead_id: crm.external_lead_id,
          property_external_id: crm.property_external_id,
          portal_listing_id: portalListingId,
          listing_id: listing?.id ?? null,
          demo: demoLabel,
          normalized: crm,
        }),
      ],
    );

    await recordConsent({
      accountId,
      leadId: lead.id,
      mobile: crm.phone,
      email: crm.email,
      purpose: "property_enquiry",
      channel: "portal",
      granted: Boolean(waConsent),
      source: input.portalCode,
      meta: { demo: demoLabel, channel },
    });

    if (assignment.userId) {
      const agent = await sqlOne<{ name: string }>(
        `select name from portal_users where id=$1 and account_id=$2`,
        [assignment.userId, accountId],
      );
      await sql(
        `insert into lead_activities (account_id, lead_id, activity_type, body, meta)
         values ($1,$2,'assignment',$3,$4::jsonb)`,
        [
          accountId,
          lead.id,
          `Assigned to ${agent?.name || "agent"} (${assignment.strategy})`,
          JSON.stringify(assignment),
        ],
      );
      await queueNotifications({
        accountId,
        leadId: lead.id,
        portalCode: input.portalCode,
        channel,
        kind: "assignment",
        detail: `Agent assignment notification · ${assignment.strategy}`,
      });
    }

    await sql(
      `insert into website_events (account_id, event_type, path, listing_id, source, meta)
       values ($1,'portal_lead',$2,$3,$4,$5::jsonb)`,
      [
        accountId,
        `/api/webhooks/portals/${input.portalCode}`,
        listing?.id ?? null,
        input.portalCode,
        JSON.stringify({ lead_id: lead.id, channel, demo: demoLabel }),
      ],
    );

    await queueNotifications({
      accountId,
      leadId: lead.id,
      portalCode: input.portalCode,
      channel,
      kind: repeatEnquiry ? "repeat_enquiry" : "new_lead",
      detail: `${repeatEnquiry ? "Repeat" : "New"} portal lead from ${input.portalCode}`,
    });

    await queueNotifications({
      accountId,
      leadId: lead.id,
      portalCode: input.portalCode,
      channel,
      kind: "follow_up",
      detail: `Follow-up reminder scheduled for ${followUpAt}`,
    });

    // Automated WhatsApp welcome — only when consent + eligible source; demo = simulated not delivered
    if (waConsent && isWelcomeEligibleSource(crm.source)) {
      await fireAutomationTrigger({
        accountId,
        triggerKey: "lead_created",
        leadId: lead.id,
        demo: demoLabel || undefined,
        payload: { source: crm.source, channel },
      });
      if (assignment.userId) {
        await fireAutomationTrigger({
          accountId,
          triggerKey: "lead_assigned",
          leadId: lead.id,
          demo: demoLabel || undefined,
          payload: { assigned_to_user_id: assignment.userId },
        });
      }
      await processAutomationJobs({ accountId, limit: 5 });
    }

    await writeAudit(accountId, "portal.lead.ingest", lead.id, {
      portal: input.portalCode,
      channel,
      demo: demoLabel,
      assigned_to_user_id: assignment.userId,
    });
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
    status: demoLabel ? "demo" : "success",
    responseMeta: {
      lead_id: lead?.id,
      external_lead_id: crm.external_lead_id,
      channel,
      assigned_to_user_id: assignment.userId,
      duplicate_of: prior?.id ?? null,
      demo: demoLabel,
    },
  });

  return {
    ok: true as const,
    duplicate: false,
    eventId: event?.id,
    leadId: lead?.id,
    accountId,
    channel,
    assignedToUserId: assignment.userId,
    demo: demoLabel,
  };
}
