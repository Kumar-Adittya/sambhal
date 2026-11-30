import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { computeLeadScore } from "@/lib/scoring";
import type { Listing } from "@/lib/types";
import { credentialsHint, decryptPortalCredentials, encryptPortalCredentials } from "./crypto";
import { PORTAL_SEED_CATALOG } from "./catalog";
import { getPortalAdapter, getPortalCatalog } from "./registry";
import type {
  PortalCode,
  PortalConnectionStatus,
  PortalMode,
  PortalPropertyPayload,
  PortalPublishStatus,
} from "./types";
import { isPortalCode, portalDisplayStatus, publishDisplayStatus } from "./types";

export type PortalAccountRow = {
  id: string;
  account_id: string;
  portal_code: PortalCode;
  display_name: string;
  mode: PortalMode;
  connection_status: PortalConnectionStatus;
  account_external_id: string | null;
  account_label: string | null;
  credentials_hint: string | null;
  api_available: boolean;
  can_publish: boolean;
  can_sync_leads: boolean;
  last_sync_at: string | null;
  last_error: string | null;
  setup_notes: string | null;
  config: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

export type PortalListingRow = {
  id: string;
  account_id: string;
  listing_id: string;
  portal_account_id: string;
  portal_code: PortalCode;
  external_listing_id: string | null;
  status: PortalPublishStatus;
  last_error: string | null;
  published_at: string | null;
  delisted_at: string | null;
  updated_at: string;
  title?: string;
  property_code?: string;
  city?: string;
  locality?: string;
};

async function writeAudit(
  accountId: string,
  action: string,
  entityType: string,
  entityId: string | null,
  detail: Record<string, unknown>,
  actorUserId?: string | null,
) {
  await sql(
    `insert into portal_audit_logs (account_id, actor_user_id, action, entity_type, entity_id, detail)
     values ($1,$2,$3,$4,$5,$6::jsonb)`,
    [
      accountId,
      actorUserId ?? null,
      action,
      entityType,
      entityId,
      JSON.stringify(detail),
    ],
  );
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

export function listingToPayload(listing: Listing): PortalPropertyPayload {
  return {
    listingId: listing.id,
    propertyCode: listing.property_code,
    title: listing.title,
    propertyType: listing.property_type,
    listingType: listing.listing_type,
    category: listing.category,
    city: listing.city,
    locality: listing.locality,
    address: listing.address,
    price: Number(listing.price),
    negotiable: listing.negotiable,
    bhk: listing.bhk != null ? Number(listing.bhk) : null,
    bathrooms: listing.bathrooms != null ? Number(listing.bathrooms) : null,
    area: listing.area != null ? Number(listing.area) : null,
    areaUnit: listing.area_unit,
    furnishing: listing.furnishing,
    description: listing.description,
    images: listing.images,
    amenities: listing.amenities,
    availability: listing.availability,
  };
}

export async function ensurePortalRowsForAccount(accountId: string) {
  await ensureSeeded();
  for (const entry of PORTAL_SEED_CATALOG) {
    const existing = await sqlOne<{ id: string }>(
      `select id from portal_accounts where account_id=$1 and portal_code=$2`,
      [accountId, entry.code],
    );
    if (existing) continue;

    const inserted = await sqlOne<{ id: string }>(
      `insert into portal_accounts
        (account_id, portal_code, display_name, mode, connection_status, api_available,
         can_publish, can_sync_leads, setup_notes, config)
       values ($1,$2,$3,'demo','demo_mode',$4,$5,$6,$7,$8::jsonb)
       returning id`,
      [
        accountId,
        entry.code,
        entry.name,
        entry.capabilities.publishProperty || entry.capabilities.webhookLeads,
        entry.capabilities.publishProperty,
        entry.capabilities.webhookLeads ||
          entry.capabilities.apiLeads ||
          entry.capabilities.emailLeads,
        entry.setupNotes,
        JSON.stringify({ strategy: entry.strategy }),
      ],
    );

    if (inserted?.id) {
      await sql(
        `insert into portal_integrations
          (account_id, portal_account_id, portal_code, strategy, capabilities, enabled, config)
         values ($1,$2,$3,$4,$5::jsonb,true,$6::jsonb)
         on conflict (account_id, portal_code) do nothing`,
        [
          accountId,
          inserted.id,
          entry.code,
          entry.strategy,
          JSON.stringify(entry.capabilities),
          JSON.stringify({}),
        ],
      );
    }
  }
}

export async function listPortalIntegrations(accountId: string) {
  await ensurePortalRowsForAccount(accountId);
  const catalog = getPortalCatalog();
  const rows = await sql<PortalAccountRow>(
    `select id, account_id, portal_code, display_name, mode, connection_status,
            account_external_id, account_label, credentials_hint, api_available,
            can_publish, can_sync_leads, last_sync_at, last_error, setup_notes,
            config, created_at, updated_at
     from portal_accounts
     where account_id=$1
     order by portal_code`,
    [accountId],
  );

  const integrations = await sql<{
    portal_code: PortalCode;
    strategy: string;
    capabilities: Record<string, unknown>;
    enabled: boolean;
  }>(
    `select portal_code, strategy, capabilities, enabled
     from portal_integrations where account_id=$1`,
    [accountId],
  );
  const byCode = new Map(integrations.map((i) => [i.portal_code, i]));

  return catalog.map((entry) => {
    const row = rows.find((r) => r.portal_code === entry.code)!;
    const integration = byCode.get(entry.code);
    return {
      ...entry,
      account: {
        id: row.id,
        mode: row.mode,
        connection_status: row.connection_status,
        status_label: portalDisplayStatus(row.connection_status, row.mode),
        account_label: row.account_label,
        credentials_hint: row.credentials_hint,
        api_available: row.api_available,
        can_publish: row.can_publish,
        can_sync_leads: row.can_sync_leads,
        last_sync_at: row.last_sync_at,
        last_error: row.last_error,
        setup_notes: row.setup_notes,
      },
      strategy: integration?.strategy ?? entry.defaultStrategy,
      enabled: integration?.enabled ?? true,
      capabilities: entry.capabilities,
    };
  });
}

export async function connectPortal(input: {
  accountId: string;
  portalCode: PortalCode;
  mode: PortalMode;
  credentials?: Record<string, string>;
  actorUserId?: string | null;
}) {
  await ensurePortalRowsForAccount(input.accountId);
  const adapter = getPortalAdapter(input.portalCode);
  const result = await adapter.connect({
    accountId: input.accountId,
    portalCode: input.portalCode,
    mode: input.mode,
    credentials: input.credentials,
  });

  const encrypted =
    input.credentials && Object.keys(input.credentials).length > 0
      ? encryptPortalCredentials(input.credentials)
      : null;
  const hint = input.credentials ? credentialsHint(input.credentials) : null;

  await sql(
    `update portal_accounts set
       mode=$3,
       connection_status=$4,
       account_label=coalesce($5, account_label),
       credentials_encrypted=coalesce($6, credentials_encrypted),
       credentials_hint=coalesce($7, credentials_hint),
       api_available=$8,
       can_publish=$9,
       can_sync_leads=$10,
       last_error=$11,
       last_sync_at=now(),
       updated_at=now()
     where account_id=$1 and portal_code=$2`,
    [
      input.accountId,
      input.portalCode,
      result.mode,
      result.status,
      result.accountLabel ?? hint,
      encrypted,
      hint,
      result.apiAvailable,
      result.canPublish,
      result.canSyncLeads,
      result.ok ? null : result.message,
    ],
  );

  await writeSyncLog({
    accountId: input.accountId,
    portalCode: input.portalCode,
    action: "connect",
    status: result.demo ? "demo" : result.ok ? "success" : "failed",
    responseMeta: { message: result.message, status: result.status },
    errorMessage: result.ok ? null : result.message,
  });
  await writeAudit(
    input.accountId,
    "portal.connect",
    "portal_account",
    input.portalCode,
    { mode: result.mode, status: result.status, demo: result.demo },
    input.actorUserId,
  );

  return result;
}

export async function disconnectPortal(input: {
  accountId: string;
  portalCode: PortalCode;
  actorUserId?: string | null;
}) {
  await ensurePortalRowsForAccount(input.accountId);
  await sql(
    `update portal_accounts set
       mode='demo',
       connection_status='not_connected',
       credentials_encrypted=null,
       credentials_hint=null,
       account_label=null,
       api_available=false,
       can_publish=false,
       can_sync_leads=false,
       last_error=null,
       updated_at=now()
     where account_id=$1 and portal_code=$2`,
    [input.accountId, input.portalCode],
  );
  await writeAudit(
    input.accountId,
    "portal.disconnect",
    "portal_account",
    input.portalCode,
    {},
    input.actorUserId,
  );
}

export async function listPortalListings(accountId: string) {
  await ensureSeeded();
  return sql<PortalListingRow>(
    `select pl.id, pl.account_id, pl.listing_id, pl.portal_account_id, pl.portal_code,
            pl.external_listing_id, pl.status, pl.last_error, pl.published_at, pl.delisted_at,
            pl.updated_at, l.title, l.property_code, l.city, l.locality
     from portal_listings pl
     join listings l on l.id = pl.listing_id and l.account_id = pl.account_id
     where pl.account_id=$1
     order by pl.updated_at desc`,
    [accountId],
  );
}

export async function listPortalSyncLogs(accountId: string, limit = 25) {
  await ensureSeeded();
  return sql<{
    id: string;
    portal_code: PortalCode;
    listing_id: string | null;
    action: string;
    status: string;
    error_message: string | null;
    response_meta: Record<string, unknown> | null;
    created_at: string;
  }>(
    `select id, portal_code, listing_id, action, status, error_message, response_meta, created_at
     from portal_sync_logs
     where account_id=$1
     order by created_at desc
     limit $2`,
    [accountId, limit],
  );
}

/** Authorized XML/CSV/manual export preview — never marks the listing as published. */
export async function buildDistributionExport(input: {
  accountId: string;
  listingId: string;
  portalCodes: PortalCode[];
}) {
  const listing = await sqlOne<Listing>(
    `select * from listings where account_id=$1 and id=$2`,
    [input.accountId, input.listingId],
  );
  if (!listing) return { error: "listing_not_found" as const };

  await ensurePortalRowsForAccount(input.accountId);
  const payload = listingToPayload(listing);
  const exports = [];

  for (const code of input.portalCodes) {
    const adapter = getPortalAdapter(code);
    const account = await sqlOne<PortalAccountRow>(
      `select * from portal_accounts where account_id=$1 and portal_code=$2`,
      [input.accountId, code],
    );
    const validation = await adapter.validateProperty(
      {
        accountId: input.accountId,
        portalCode: code,
        mode: account?.mode ?? "demo",
      },
      payload,
    );
    const mapped = adapter.mapProperty(payload);
    exports.push({
      portal_code: code,
      portal_name: adapter.name,
      strategy: adapter.strategy,
      mode: account?.mode ?? "demo",
      demo: (account?.mode ?? "demo") === "demo",
      validation_ok: validation.ok,
      issues: validation.issues,
      mapped,
      // Explicit label so UI never confuses export with live publication
      publication_claim: "export_only_not_published" as const,
      note:
        adapter.strategy === "csv_export"
          ? "Authorized CSV export payload for manual partner upload. Not published."
          : adapter.strategy === "xml_feed"
            ? "Authorized XML/feed mapping for partner submission. Not published."
            : "Manual workflow payload. Not a live portal publication.",
    });

    await writeSyncLog({
      accountId: input.accountId,
      portalCode: code,
      listingId: input.listingId,
      action: "export",
      status: account?.mode === "demo" ? "demo" : "pending",
      requestMeta: { strategy: adapter.strategy },
      responseMeta: { publication_claim: "export_only_not_published" },
    });
  }

  return { listing, exports };
}

export async function previewDistribution(input: {
  accountId: string;
  listingId: string;
  portalCodes: PortalCode[];
}) {
  const listing = await sqlOne<Listing>(
    `select * from listings where account_id=$1 and id=$2`,
    [input.accountId, input.listingId],
  );
  if (!listing) return { error: "listing_not_found" as const };

  await ensurePortalRowsForAccount(input.accountId);
  const payload = listingToPayload(listing);
  const previews = [];

  for (const code of input.portalCodes) {
    const adapter = getPortalAdapter(code);
    const account = await sqlOne<PortalAccountRow>(
      `select * from portal_accounts where account_id=$1 and portal_code=$2`,
      [input.accountId, code],
    );
    const validation = await adapter.validateProperty(
      {
        accountId: input.accountId,
        portalCode: code,
        mode: account?.mode ?? "demo",
      },
      payload,
    );
    previews.push({
      portal_code: code,
      portal_name: adapter.name,
      strategy: adapter.strategy,
      connection_status: account?.connection_status ?? "not_connected",
      mode: account?.mode ?? "demo",
      validation,
      status_label: portalDisplayStatus(
        account?.connection_status ?? "not_connected",
        account?.mode ?? "demo",
      ),
    });
  }

  return { listing, payload, previews };
}

export async function submitDistribution(input: {
  accountId: string;
  listingId: string;
  portalCodes: PortalCode[];
  action: "publish" | "update" | "delist" | "retry";
  actorUserId?: string | null;
}) {
  const listing = await sqlOne<Listing>(
    `select * from listings where account_id=$1 and id=$2`,
    [input.accountId, input.listingId],
  );
  if (!listing) return { error: "listing_not_found" as const };

  await ensurePortalRowsForAccount(input.accountId);
  const payload = listingToPayload(listing);
  const results = [];

  for (const code of input.portalCodes) {
    const adapter = getPortalAdapter(code);
    const portalAccount = await sqlOne<PortalAccountRow>(
      `select * from portal_accounts where account_id=$1 and portal_code=$2`,
      [input.accountId, code],
    );
    if (!portalAccount) continue;

    const existing = await sqlOne<PortalListingRow>(
      `select * from portal_listings where account_id=$1 and listing_id=$2 and portal_code=$3`,
      [input.accountId, input.listingId, code],
    );

    const credentials = decryptPortalCredentials(
      (
        await sqlOne<{ credentials_encrypted: string | null }>(
          `select credentials_encrypted from portal_accounts where id=$1`,
          [portalAccount.id],
        )
      )?.credentials_encrypted,
    );

    const ctx = {
      accountId: input.accountId,
      portalCode: code,
      mode: portalAccount.mode,
      credentials: credentials ?? undefined,
      config: portalAccount.config ?? undefined,
    };

    let outcome;
    if (input.action === "retry") {
      // Retry only failed (or pending) rows; skip portals with no prior attempt.
      if (!existing) {
        outcome = {
          ok: false,
          demo: portalAccount.mode === "demo",
          status: "failed" as PortalPublishStatus,
          message: "Nothing to retry — submit a publishing request first.",
        };
      } else if (existing.status !== "failed" && !existing.status.includes("pending")) {
        outcome = {
          ok: true,
          demo: portalAccount.mode === "demo" || existing.status === "demo_simulated",
          status: existing.status,
          externalListingId: existing.external_listing_id ?? undefined,
          message: `Skipped retry — current status is ${publishDisplayStatus(existing.status)}.`,
        };
      } else if (existing.external_listing_id && adapter.capabilities.updateProperty) {
        outcome = await adapter.updateProperty(ctx, payload, existing.external_listing_id);
      } else {
        outcome = await adapter.publishProperty(ctx, payload);
      }
    } else if (input.action === "delist") {
      if (!existing?.external_listing_id) {
        outcome = {
          ok: false,
          demo: portalAccount.mode === "demo",
          status: "failed" as PortalPublishStatus,
          message: "No published listing to delist on this portal.",
        };
      } else {
        outcome = await adapter.removeProperty(ctx, existing.external_listing_id);
      }
    } else if (input.action === "update" && existing?.external_listing_id) {
      outcome = await adapter.updateProperty(ctx, payload, existing.external_listing_id);
    } else if (input.action === "update") {
      outcome = {
        ok: false,
        demo: portalAccount.mode === "demo",
        status: "failed" as PortalPublishStatus,
        message: "No existing portal listing to update — publish first.",
      };
    } else {
      outcome = await adapter.publishProperty(ctx, payload);
    }

    const upserted = await upsertPortalListing({
      accountId: input.accountId,
      listingId: input.listingId,
      portalAccountId: portalAccount.id,
      portalCode: code,
      externalListingId: outcome.externalListingId ?? existing?.external_listing_id ?? null,
      status: outcome.status,
      payload: outcome.responseMeta ?? {},
      error: outcome.ok ? null : outcome.message,
      action: input.action,
      ok: outcome.ok,
    });

    await writeSyncLog({
      accountId: input.accountId,
      portalCode: code,
      portalListingId: upserted.id,
      listingId: input.listingId,
      action: input.action,
      status: outcome.demo ? "demo" : outcome.ok ? (outcome.status.includes("pending") ? "pending" : "success") : "failed",
      requestMeta: { action: input.action },
      responseMeta: {
        message: outcome.message,
        status: outcome.status,
        demo: outcome.demo,
        display: publishDisplayStatus(outcome.status),
      },
      errorMessage: outcome.ok ? null : outcome.message,
    });

    await sql(
      `update portal_accounts set last_sync_at=now(), last_error=$3, updated_at=now()
       where account_id=$1 and portal_code=$2`,
      [input.accountId, code, outcome.ok ? null : outcome.message],
    );

    results.push({
      portal_code: code,
      portal_name: adapter.name,
      ...outcome,
      status_label: publishDisplayStatus(outcome.status),
      portal_listing_id: upserted.id,
    });
  }

  await writeAudit(
    input.accountId,
    `portal.distribution.${input.action}`,
    "listing",
    input.listingId,
    { portals: input.portalCodes, results: results.map((r) => ({ code: r.portal_code, status: r.status })) },
    input.actorUserId,
  );

  return { listing, results };
}

async function upsertPortalListing(input: {
  accountId: string;
  listingId: string;
  portalAccountId: string;
  portalCode: PortalCode;
  externalListingId: string | null;
  status: PortalPublishStatus;
  payload: Record<string, unknown>;
  error: string | null;
  action: string;
  ok: boolean;
}) {
  const existing = await sqlOne<{ id: string }>(
    `select id from portal_listings where account_id=$1 and listing_id=$2 and portal_code=$3`,
    [input.accountId, input.listingId, input.portalCode],
  );

  if (existing?.id) {
    await sql(
      `update portal_listings set
         external_listing_id = coalesce($3, external_listing_id),
         status = $4,
         last_payload = $5::jsonb,
         last_error = $6,
         published_at = case when $4 = 'published' then now() else published_at end,
         delisted_at = case when $7 = 'delist' and $8 then now() else delisted_at end,
         updated_at = now()
       where id=$1 and account_id=$2`,
      [
        existing.id,
        input.accountId,
        input.externalListingId,
        input.status,
        JSON.stringify(input.payload),
        input.error,
        input.action,
        input.ok,
      ],
    );
    return existing;
  }

  const created = await sqlOne<{ id: string }>(
    `insert into portal_listings
      (account_id, listing_id, portal_account_id, portal_code, external_listing_id, status,
       last_payload, last_error, published_at, delisted_at)
     values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,
       case when $6 = 'published' then now() else null end,
       case when $9 = 'delist' and $10 then now() else null end)
     returning id`,
    [
      input.accountId,
      input.listingId,
      input.portalAccountId,
      input.portalCode,
      input.externalListingId,
      input.status,
      JSON.stringify(input.payload),
      input.error,
      input.action,
      input.ok,
    ],
  );
  return created!;
}

export async function ingestPortalLead(input: {
  portalCode: PortalCode;
  payload: Record<string, unknown>;
  headers?: Record<string, string>;
  accountIdHint?: string | null;
}) {
  await ensureSeeded();
  if (!isPortalCode(input.portalCode)) {
    return { ok: false as const, error: "invalid_portal" };
  }

  const adapter = getPortalAdapter(input.portalCode);
  const normalized = adapter.normalizeLead(input.payload);
  const eventId = normalized?.externalLeadId
    ? `${input.portalCode}:${normalized.externalLeadId}`
    : String(input.payload.event_id || input.payload.id || "").trim() || null;

  if (eventId) {
    const dup = await sqlOne<{ id: string; processing_status: string; lead_id: string | null }>(
      `select id, processing_status, lead_id from portal_webhook_events
       where portal_code=$1 and event_id=$2`,
      [input.portalCode, eventId],
    );
    if (dup) {
      return {
        ok: true as const,
        duplicate: true,
        eventId: dup.id,
        leadId: dup.lead_id,
      };
    }
  }

  const event = await sqlOne<{ id: string }>(
    `insert into portal_webhook_events
      (account_id, portal_code, event_id, payload, headers_meta, processing_status)
     values ($1,$2,$3,$4::jsonb,$5::jsonb,'received')
     returning id`,
    [
      input.accountIdHint ?? null,
      input.portalCode,
      eventId,
      JSON.stringify(input.payload),
      JSON.stringify(input.headers ?? {}),
    ],
  );

  if (!normalized) {
    await sql(
      `update portal_webhook_events set processing_status='failed', error_message=$2, processed_at=now()
       where id=$1`,
      [event?.id, "Unable to normalize portal payload"],
    );
    return { ok: false as const, error: "normalize_failed", eventId: event?.id };
  }

  let accountId = input.accountIdHint ?? null;
  let portalListingId: string | null = null;
  let listingId: string | null = null;

  if (normalized.externalListingId) {
    const mapped = await sqlOne<{
      id: string;
      account_id: string;
      listing_id: string;
    }>(
      `select id, account_id, listing_id from portal_listings
       where portal_code=$1 and external_listing_id=$2
       ${accountId ? "and account_id=$3" : ""}
       limit 1`,
      accountId
        ? [input.portalCode, normalized.externalListingId, accountId]
        : [input.portalCode, normalized.externalListingId],
    );
    if (mapped) {
      accountId = mapped.account_id;
      portalListingId = mapped.id;
      listingId = mapped.listing_id;
    }
  }

  if (!accountId) {
    // Resolve via connected portal account label / single match is unsafe —
    // require account hint header for multi-tenant safety.
    await sql(
      `update portal_webhook_events set processing_status='failed', error_message=$2, processed_at=now()
       where id=$1`,
      [event?.id, "account_id could not be resolved securely"],
    );
    return { ok: false as const, error: "account_unresolved", eventId: event?.id };
  }

  // Tenant isolation: listing must belong to same account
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
      normalized.message ?? null,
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
        `Lead captured from ${adapter.name}${prior?.id ? " (possible duplicate enquiry)" : ""}`,
        JSON.stringify({
          portal: input.portalCode,
          external_lead_id: normalized.externalLeadId,
          portal_listing_id: portalListingId,
        }),
      ],
    );

    await sql(
      `insert into automation_execution_logs (account_id, status, detail)
       values ($1,'ok',$2)`,
      [accountId, `Portal lead ingested from ${input.portalCode}: ${lead.id}`],
    );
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
    action: "lead_ingest",
    status: "success",
    responseMeta: { lead_id: lead?.id, external_lead_id: normalized.externalLeadId },
  });

  return {
    ok: true as const,
    duplicate: false,
    eventId: event?.id,
    leadId: lead?.id,
    accountId,
  };
}

export function parsePortalCodes(value: unknown): PortalCode[] {
  if (!Array.isArray(value)) return [];
  return value.map(String).filter(isPortalCode);
}
