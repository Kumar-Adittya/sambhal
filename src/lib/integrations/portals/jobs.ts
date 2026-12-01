import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import type { Listing } from "@/lib/types";
import { decryptPortalCredentials } from "./crypto";
import { getPortalAdapter } from "./registry";
import type {
  PortalCode,
  PortalPublishJobAction,
  PortalPublishStatus,
  PortalPropertyPayload,
} from "./types";
import { isPortalCode, publishDisplayStatus } from "./types";

export type PortalPublishJobRow = {
  id: string;
  account_id: string;
  listing_id: string;
  portal_listing_id: string | null;
  portal_code: PortalCode;
  action: PortalPublishJobAction;
  status: string;
  attempts: number;
  max_attempts: number;
  demo: boolean;
  last_error: string | null;
  created_at: string;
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

export async function enqueuePublishJob(input: {
  accountId: string;
  listingId: string;
  portalListingId: string | null;
  portalCode: PortalCode;
  action: PortalPublishJobAction;
  demo: boolean;
  requestMeta?: Record<string, unknown>;
}) {
  await ensureSeeded();
  // Prevent duplicate active jobs for the same listing+portal+action.
  const active = await sqlOne<{ id: string }>(
    `select id from portal_publish_jobs
     where account_id=$1 and listing_id=$2 and portal_code=$3 and action=$4
       and status in ('queued','processing')
     limit 1`,
    [input.accountId, input.listingId, input.portalCode, input.action],
  );
  if (active?.id) return { jobId: active.id, duplicate: true as const };

  const row = await sqlOne<{ id: string }>(
    `insert into portal_publish_jobs
      (account_id, listing_id, portal_listing_id, portal_code, action, status, demo, request_meta)
     values ($1,$2,$3,$4,$5,'queued',$6,$7::jsonb)
     returning id`,
    [
      input.accountId,
      input.listingId,
      input.portalListingId,
      input.portalCode,
      input.action,
      input.demo,
      JSON.stringify(input.requestMeta ?? {}),
    ],
  );
  return { jobId: row!.id, duplicate: false as const };
}

async function applyListingStatus(input: {
  accountId: string;
  portalListingId: string | null;
  listingId: string;
  portalAccountId: string;
  portalCode: PortalCode;
  externalListingId: string | null;
  status: PortalPublishStatus;
  payload: Record<string, unknown>;
  error: string | null;
  action: string;
}) {
  const existingId =
    input.portalListingId ||
    (
      await sqlOne<{ id: string }>(
        `select id from portal_listings where account_id=$1 and listing_id=$2 and portal_code=$3`,
        [input.accountId, input.listingId, input.portalCode],
      )
    )?.id;

  if (existingId) {
    await sql(
      `update portal_listings set
         external_listing_id = coalesce($3, external_listing_id),
         status = $4,
         last_payload = $5::jsonb,
         last_error = $6,
         published_at = case when $4 = 'published' then coalesce(published_at, now()) else published_at end,
         delisted_at = case when $4 = 'delisted' then now() else delisted_at end,
         updated_at = now()
       where id=$1 and account_id=$2`,
      [
        existingId,
        input.accountId,
        input.externalListingId,
        input.status,
        JSON.stringify(input.payload),
        input.error,
      ],
    );
    return existingId;
  }

  const created = await sqlOne<{ id: string }>(
    `insert into portal_listings
      (account_id, listing_id, portal_account_id, portal_code, external_listing_id, status,
       last_payload, last_error, published_at, delisted_at)
     values ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,
       case when $6 = 'published' then now() else null end,
       case when $6 = 'delisted' then now() else null end)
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
    ],
  );
  return created!.id;
}

/**
 * Safe DB-backed worker. Processes queued jobs for one account (or globally).
 * Runs inline after enqueue so serverless/PGlite environments still complete work
 * without requiring Redis/BullMQ.
 */
export async function processQueuedPublishJobs(input?: {
  accountId?: string;
  limit?: number;
  payloadFor?: (listing: Listing) => PortalPropertyPayload | Promise<PortalPropertyPayload>;
  skipReclaim?: boolean;
}) {
  await ensureSeeded();
  if (!input?.skipReclaim) {
    const { reclaimStaleJobs } = await import("@/lib/jobs/recovery");
    await reclaimStaleJobs({
      queues: ["portal_publish_jobs"],
      accountId: input?.accountId,
    });
  }
  const limit = input?.limit ?? 20;
  // Atomic claim with SKIP LOCKED — concurrent workers cannot process the same row.
  const jobs = input?.accountId
    ? await sql<PortalPublishJobRow>(
        `update portal_publish_jobs
         set status='processing', attempts=attempts+1, started_at=now(), updated_at=now()
         where id in (
           select id from portal_publish_jobs
           where status='queued' and available_at <= now() and account_id=$1
           order by created_at asc
           limit $2
           for update skip locked
         )
         returning *`,
        [input.accountId, limit],
      )
    : await sql<PortalPublishJobRow>(
        `update portal_publish_jobs
         set status='processing', attempts=attempts+1, started_at=now(), updated_at=now()
         where id in (
           select id from portal_publish_jobs
           where status='queued' and available_at <= now()
           order by created_at asc
           limit $1
           for update skip locked
         )
         returning *`,
        [limit],
      );

  const results = [];

  for (const job of jobs) {
    if (!isPortalCode(job.portal_code)) continue;

    const portalAccount = await sqlOne<{
      id: string;
      mode: string;
      connection_status: string;
      credentials_encrypted: string | null;
      config: Record<string, unknown> | null;
    }>(
      `select id, mode, connection_status, credentials_encrypted, config
       from portal_accounts where account_id=$1 and portal_code=$2`,
      [job.account_id, job.portal_code],
    );

    if (!portalAccount) {
      await failJob(job, "Portal account missing");
      results.push({ jobId: job.id, ok: false });
      continue;
    }

    await sql(
      `update portal_listings set status='processing', updated_at=now()
       where account_id=$1 and listing_id=$2 and portal_code=$3`,
      [job.account_id, job.listing_id, job.portal_code],
    );

    const listing = await sqlOne<Listing>(
      `select * from listings where account_id=$1 and id=$2`,
      [job.account_id, job.listing_id],
    );
    if (!listing) {
      await failJob(job, "Listing not found");
      results.push({ jobId: job.id, ok: false });
      continue;
    }

    const adapter = getPortalAdapter(job.portal_code);
    const credentials = decryptPortalCredentials(portalAccount.credentials_encrypted);
    const ctx = {
      accountId: job.account_id,
      portalCode: job.portal_code,
      mode: (portalAccount.mode === "live" ? "live" : "demo") as "demo" | "live",
      credentials: credentials ?? undefined,
      config: portalAccount.config ?? undefined,
    };

    const payload = input?.payloadFor
      ? await input.payloadFor(listing)
      : ({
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
        } satisfies PortalPropertyPayload);

    const existing = await sqlOne<{ id: string; external_listing_id: string | null; status: string }>(
      `select id, external_listing_id, status from portal_listings
       where account_id=$1 and listing_id=$2 and portal_code=$3`,
      [job.account_id, job.listing_id, job.portal_code],
    );

    let outcome;
    const action = job.action === "retry" ? "publish" : job.action;
    try {
      if (action === "delist") {
        if (!existing?.external_listing_id) {
          outcome = {
            ok: false as const,
            demo: ctx.mode === "demo",
            status: "failed" as PortalPublishStatus,
            message: "No published listing to delist on this portal.",
          };
        } else {
          outcome = await adapter.removeProperty(ctx, existing.external_listing_id);
        }
      } else if (action === "update") {
        if (!existing?.external_listing_id) {
          outcome = {
            ok: false as const,
            demo: ctx.mode === "demo",
            status: "failed" as PortalPublishStatus,
            message: "No existing portal listing to update — publish first.",
          };
        } else {
          outcome = await adapter.updateProperty(ctx, payload, existing.external_listing_id);
        }
      } else {
        outcome = await adapter.publishProperty(ctx, payload);
      }
    } catch (err) {
      outcome = {
        ok: false as const,
        demo: ctx.mode === "demo",
        status: "failed" as PortalPublishStatus,
        message: err instanceof Error ? err.message : "Job processing failed",
      };
    }

    const portalListingId = await applyListingStatus({
      accountId: job.account_id,
      portalListingId: existing?.id ?? job.portal_listing_id,
      listingId: job.listing_id,
      portalAccountId: portalAccount.id,
      portalCode: job.portal_code,
      externalListingId: outcome.externalListingId ?? existing?.external_listing_id ?? null,
      status: outcome.status,
      payload: outcome.responseMeta ?? {},
      error: outcome.ok ? null : outcome.message,
      action: job.action,
    });

    await writeSyncLog({
      accountId: job.account_id,
      portalCode: job.portal_code,
      portalListingId,
      listingId: job.listing_id,
      action: `job.${job.action}`,
      status: outcome.demo
        ? "demo"
        : outcome.ok
          ? outcome.status === "awaiting_approval" || outcome.status === "queued"
            ? "pending"
            : "success"
          : "failed",
      requestMeta: { job_id: job.id, action: job.action },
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
      [job.account_id, job.portal_code, outcome.ok ? null : outcome.message],
    );

    await sql(
      `update portal_publish_jobs
       set status=$2, portal_listing_id=$3, result_meta=$4::jsonb, last_error=$5,
           finished_at=now(), updated_at=now()
       where id=$1`,
      [
        job.id,
        outcome.ok ? "completed" : "failed",
        portalListingId,
        JSON.stringify({
          status: outcome.status,
          message: outcome.message,
          demo: outcome.demo,
          external_listing_id: outcome.externalListingId ?? null,
        }),
        outcome.ok ? null : outcome.message,
      ],
    );

    results.push({
      jobId: job.id,
      portal_code: job.portal_code,
      ok: outcome.ok,
      demo: outcome.demo,
      status: outcome.status,
      message: outcome.message,
      status_label: publishDisplayStatus(outcome.status),
      portal_listing_id: portalListingId,
      externalListingId: outcome.externalListingId,
    });
  }

  return results;
}

async function failJob(job: PortalPublishJobRow, message: string) {
  await sql(
    `update portal_publish_jobs
     set status='failed', last_error=$2, finished_at=now(), updated_at=now()
     where id=$1`,
    [job.id, message],
  );
  if (isPortalCode(job.portal_code)) {
    await sql(
      `update portal_listings set status='failed', last_error=$4, updated_at=now()
       where account_id=$1 and listing_id=$2 and portal_code=$3`,
      [job.account_id, job.listing_id, job.portal_code, message],
    );
  }
}

export async function listPublishJobs(
  accountId: string,
  opts?: { listingId?: string; limit?: number },
) {
  await ensureSeeded();
  if (opts?.listingId) {
    return sql<PortalPublishJobRow>(
      `select * from portal_publish_jobs
       where account_id=$1 and listing_id=$2
       order by created_at desc
       limit $3`,
      [accountId, opts.listingId, opts.limit ?? 50],
    );
  }
  return sql<PortalPublishJobRow>(
    `select * from portal_publish_jobs
     where account_id=$1
     order by created_at desc
     limit $2`,
    [accountId, opts?.limit ?? 50],
  );
}
