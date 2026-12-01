import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import type { Listing } from "@/lib/types";
import { credentialsHint, encryptPortalCredentials } from "./crypto";
import { PORTAL_SEED_CATALOG } from "./catalog";
import { enqueuePublishJob, listPublishJobs, processQueuedPublishJobs } from "./jobs";
import { getPortalAdapter, getPortalCatalog } from "./registry";
import type {
  PortalCode,
  PortalConnectionStatus,
  PortalDealerContact,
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

export function listingToPayload(
  listing: Listing,
  dealerContact?: PortalDealerContact | null,
): PortalPropertyPayload {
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
    dealerContact: dealerContact ?? null,
  };
}

export async function loadDealerContact(accountId: string): Promise<PortalDealerContact> {
  const row = await sqlOne<{
    business_name: string | null;
    owner_name: string | null;
    owner_email: string | null;
    whatsapp_number: string | null;
    mobile: string | null;
    contact_phone: string | null;
    contact_email: string | null;
  }>(
    `select a.owner_email,
            p.business_name, p.owner_name, p.whatsapp_number, p.mobile,
            m.contact_phone, m.contact_email
     from accounts a
     left join dealer_profiles p on p.account_id = a.id
     left join microsite_settings m on m.account_id = a.id
     where a.id = $1`,
    [accountId],
  );
  return {
    businessName: row?.business_name ?? null,
    ownerName: row?.owner_name ?? null,
    email: row?.contact_email ?? row?.owner_email ?? null,
    phone: row?.contact_phone ?? row?.mobile ?? null,
    whatsapp: row?.whatsapp_number ?? row?.mobile ?? null,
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

export async function listPortalListings(
  accountId: string,
  opts?: {
    q?: string;
    portalCode?: PortalCode | "all";
    status?: string;
    listingId?: string;
    page?: number;
    pageSize?: number;
  },
) {
  await ensureSeeded();
  const page = Math.max(1, opts?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, opts?.pageSize ?? 20));
  const offset = (page - 1) * pageSize;
  const q = opts?.q?.trim().toLowerCase() || "";
  const portalCode = opts?.portalCode && opts.portalCode !== "all" ? opts.portalCode : null;
  const status = opts?.status && opts.status !== "all" ? opts.status : null;
  const listingId = opts?.listingId || null;

  const rows = await sql<PortalListingRow & { total_count: number }>(
    `select pl.id, pl.account_id, pl.listing_id, pl.portal_account_id, pl.portal_code,
            pl.external_listing_id, pl.status, pl.last_error, pl.published_at, pl.delisted_at,
            pl.updated_at, l.title, l.property_code, l.city, l.locality,
            count(*) over()::int as total_count
     from portal_listings pl
     join listings l on l.id = pl.listing_id and l.account_id = pl.account_id
     where pl.account_id=$1
       and ($2::text is null or pl.portal_code = $2)
       and ($3::text is null or pl.status = $3)
       and ($4::uuid is null or pl.listing_id = $4)
       and (
         $5 = '' or
         lower(coalesce(l.title,'')) like '%' || $5 || '%' or
         lower(coalesce(l.property_code,'')) like '%' || $5 || '%' or
         lower(coalesce(l.city,'')) like '%' || $5 || '%' or
         lower(coalesce(l.locality,'')) like '%' || $5 || '%' or
         lower(coalesce(pl.external_listing_id,'')) like '%' || $5 || '%'
       )
     order by pl.updated_at desc
     limit $6 offset $7`,
    [accountId, portalCode, status, listingId, q, pageSize, offset],
  );

  const total = rows[0]?.total_count ?? 0;
  return {
    rows: rows.map((row) => {
      const { total_count: _, ...rest } = row;
      void _;
      return rest;
    }),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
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
  const payload = listingToPayload(listing, await loadDealerContact(input.accountId));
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
  const payload = listingToPayload(listing, await loadDealerContact(input.accountId));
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
  const dealer = await loadDealerContact(input.accountId);
  const payload = listingToPayload(listing, dealer);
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

    // Disconnected live portals cannot publish/update/delist.
    if (
      portalAccount.mode === "live" &&
      (portalAccount.connection_status === "not_connected" ||
        portalAccount.connection_status === "awaiting_credentials")
    ) {
      const upserted = await upsertPortalListing({
        accountId: input.accountId,
        listingId: input.listingId,
        portalAccountId: portalAccount.id,
        portalCode: code,
        externalListingId: existing?.external_listing_id ?? null,
        status: "failed",
        payload: {},
        error: "Portal is disconnected — connect credentials before distributing.",
        action: input.action,
        ok: false,
      });
      results.push({
        portal_code: code,
        portal_name: adapter.name,
        ok: false,
        demo: false,
        status: "failed" as PortalPublishStatus,
        message: "Portal is disconnected — connect credentials before distributing.",
        status_label: publishDisplayStatus("failed"),
        portal_listing_id: upserted.id,
      });
      continue;
    }

    if (input.action === "retry") {
      if (!existing) {
        results.push({
          portal_code: code,
          portal_name: adapter.name,
          ok: false,
          demo: portalAccount.mode === "demo",
          status: "failed" as PortalPublishStatus,
          message: "Nothing to retry — submit a publishing request first.",
          status_label: publishDisplayStatus("failed"),
          portal_listing_id: null as string | null,
        });
        continue;
      }
      const retryable = new Set([
        "failed",
        "validation_failed",
        "rejected",
        "queued",
        "awaiting_approval",
      ]);
      if (!retryable.has(existing.status)) {
        results.push({
          portal_code: code,
          portal_name: adapter.name,
          ok: true,
          demo: portalAccount.mode === "demo" || existing.status === "demo_simulated",
          status: existing.status,
          message: `Skipped retry — current status is ${publishDisplayStatus(existing.status)}.`,
          status_label: publishDisplayStatus(existing.status),
          portal_listing_id: existing.id,
          externalListingId: existing.external_listing_id ?? undefined,
        });
        continue;
      }
    }

    // Duplicate publishing prevention: already published live for this portal.
    if (
      input.action === "publish" &&
      existing?.status === "published" &&
      existing.external_listing_id
    ) {
      results.push({
        portal_code: code,
        portal_name: adapter.name,
        ok: true,
        demo: false,
        status: "published" as PortalPublishStatus,
        message: "Already published on this portal — use Update instead of Publish.",
        status_label: publishDisplayStatus("published"),
        portal_listing_id: existing.id,
        externalListingId: existing.external_listing_id,
        duplicate: true,
      });
      continue;
    }

    // Validate before enqueue for publish/update/retry.
    if (input.action === "publish" || input.action === "update" || input.action === "retry") {
      const validation = await adapter.validateProperty(
        {
          accountId: input.accountId,
          portalCode: code,
          mode: portalAccount.mode,
        },
        payload,
      );
      if (!validation.ok) {
        const upserted = await upsertPortalListing({
          accountId: input.accountId,
          listingId: input.listingId,
          portalAccountId: portalAccount.id,
          portalCode: code,
          externalListingId: existing?.external_listing_id ?? null,
          status: "validation_failed",
          payload: { issues: validation.issues, preview: validation.preview },
          error: "Validation Failed — fix required fields before publishing.",
          action: input.action,
          ok: false,
        });
        await writeSyncLog({
          accountId: input.accountId,
          portalCode: code,
          portalListingId: upserted.id,
          listingId: input.listingId,
          action: input.action,
          status: "failed",
          requestMeta: { action: input.action },
          responseMeta: { issues: validation.issues },
          errorMessage: "Validation Failed",
        });
        results.push({
          portal_code: code,
          portal_name: adapter.name,
          ok: false,
          demo: portalAccount.mode === "demo",
          status: "validation_failed" as PortalPublishStatus,
          message: "Validation Failed — fix required fields before publishing.",
          status_label: publishDisplayStatus("validation_failed"),
          portal_listing_id: upserted.id,
        });
        continue;
      }
    }

    if (input.action === "delist" && !existing?.external_listing_id) {
      results.push({
        portal_code: code,
        portal_name: adapter.name,
        ok: false,
        demo: portalAccount.mode === "demo",
        status: "failed" as PortalPublishStatus,
        message: "No published listing to delist on this portal.",
        status_label: publishDisplayStatus("failed"),
        portal_listing_id: existing?.id ?? null,
      });
      continue;
    }

    if (input.action === "update" && !existing?.external_listing_id) {
      results.push({
        portal_code: code,
        portal_name: adapter.name,
        ok: false,
        demo: portalAccount.mode === "demo",
        status: "failed" as PortalPublishStatus,
        message: "No existing portal listing to update — publish first.",
        status_label: publishDisplayStatus("failed"),
        portal_listing_id: existing?.id ?? null,
      });
      continue;
    }

    const queued = await upsertPortalListing({
      accountId: input.accountId,
      listingId: input.listingId,
      portalAccountId: portalAccount.id,
      portalCode: code,
      externalListingId: existing?.external_listing_id ?? null,
      status: "queued",
      payload: {},
      error: null,
      action: input.action,
      ok: true,
    });

    const jobAction =
      input.action === "retry"
        ? existing?.external_listing_id && adapter.capabilities.updateProperty
          ? "update"
          : "publish"
        : input.action;

    const enqueued = await enqueuePublishJob({
      accountId: input.accountId,
      listingId: input.listingId,
      portalListingId: queued.id,
      portalCode: code,
      action: jobAction,
      demo: portalAccount.mode === "demo",
      requestMeta: { requested_action: input.action },
    });

    results.push({
      portal_code: code,
      portal_name: adapter.name,
      ok: true,
      demo: portalAccount.mode === "demo",
      status: "queued" as PortalPublishStatus,
      message: enqueued.duplicate
        ? "Already queued — reusing active job."
        : "Queued for background processing.",
      status_label: publishDisplayStatus("queued"),
      portal_listing_id: queued.id,
      job_id: enqueued.jobId,
      duplicate_job: enqueued.duplicate,
    });
  }

  // Process DB-backed jobs inline (safe without Redis / external queue).
  const processed = await processQueuedPublishJobs({
    accountId: input.accountId,
    limit: Math.max(10, input.portalCodes.length * 2),
    payloadFor: async (row) => listingToPayload(row, await loadDealerContact(input.accountId)),
  });

  const byPortal = new Map(processed.map((p) => [p.portal_code, p]));
  const merged = results.map((row) => {
    const done = byPortal.get(row.portal_code);
    if (!done || row.status === "validation_failed" || row.status === "failed") return row;
    if ("duplicate" in row && row.duplicate) return row;
    return {
      ...row,
      ok: done.ok,
      demo: done.demo,
      status: done.status,
      message: done.message,
      status_label: done.status_label,
      portal_listing_id: done.portal_listing_id,
      externalListingId: done.externalListingId,
    };
  });

  await writeAudit(
    input.accountId,
    `portal.distribution.${input.action}`,
    "listing",
    input.listingId,
    {
      portals: input.portalCodes,
      results: merged.map((r) => ({ code: r.portal_code, status: r.status })),
    },
    input.actorUserId,
  );

  return { listing, results: merged, jobs: await listPublishJobs(input.accountId, { listingId: input.listingId, limit: 20 }) };
}

/**
 * Authorized confirmation only — flips Awaiting Approval → Published.
 * Never used by demo mock responses.
 */
export async function confirmPublication(input: {
  accountId: string;
  listingId: string;
  portalCode: PortalCode;
  externalListingId: string;
  actorUserId?: string | null;
}) {
  const row = await sqlOne<PortalListingRow>(
    `select * from portal_listings
     where account_id=$1 and listing_id=$2 and portal_code=$3`,
    [input.accountId, input.listingId, input.portalCode],
  );
  if (!row) return { error: "portal_listing_not_found" as const };
  if (row.status === "demo_simulated") {
    return { error: "demo_cannot_confirm_as_published" as const };
  }
  if (row.status !== "awaiting_approval" && row.status !== "processing") {
    return { error: "not_awaiting_approval" as const, status: row.status };
  }

  await sql(
    `update portal_listings set
       status='published',
       external_listing_id=$3,
       last_error=null,
       published_at=now(),
       updated_at=now()
     where id=$1 and account_id=$2`,
    [row.id, input.accountId, input.externalListingId],
  );

  await writeSyncLog({
    accountId: input.accountId,
    portalCode: input.portalCode,
    portalListingId: row.id,
    listingId: input.listingId,
    action: "confirm_publication",
    status: "success",
    responseMeta: {
      external_listing_id: input.externalListingId,
      authorized: true,
    },
  });

  await writeAudit(
    input.accountId,
    "portal.distribution.confirm",
    "portal_listing",
    row.id,
    { external_listing_id: input.externalListingId },
    input.actorUserId,
  );

  return {
    ok: true as const,
    status: "published" as const,
    status_label: publishDisplayStatus("published"),
    portal_listing_id: row.id,
  };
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
         published_at = case when $4 = 'published' then coalesce(published_at, now()) else published_at end,
         delisted_at = case when $4 = 'delisted' or ($7 = 'delist' and $8) then now() else delisted_at end,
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

export { ingestPortalLead } from "./lead-ingest";

export function parsePortalCodes(value: unknown): PortalCode[] {
  if (!Array.isArray(value)) return [];
  return value.map(String).filter(isPortalCode);
}
