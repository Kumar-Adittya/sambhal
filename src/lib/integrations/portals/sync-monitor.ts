import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { enqueuePublishJob, processQueuedPublishJobs } from "./jobs";
import { enqueueWebhookJob, processQueuedWebhookJobs } from "./webhook-jobs";
import { isPortalCode, type PortalCode } from "./types";

export type SyncMonitorFilters = {
  portal?: string | null;
  status?: string | null;
  from?: string | null;
  to?: string | null;
  q?: string | null;
  page?: number;
  pageSize?: number;
};

function dateClause(column: string, from: string | null | undefined, to: string | null | undefined, params: unknown[]) {
  let clause = "";
  if (from) {
    params.push(from);
    clause += ` and ${column} >= $${params.length}::timestamptz`;
  }
  if (to) {
    params.push(to);
    clause += ` and ${column} < ($${params.length}::date + interval '1 day')`;
  }
  return clause;
}

export async function getPortalConnectionHealth(accountId: string) {
  await ensureSeeded();
  return sql<{
    portal_code: string;
    mode: string;
    connection_status: string;
    last_sync_at: string | null;
    last_error: string | null;
    can_publish: boolean;
    can_sync_leads: boolean;
  }>(
    `select portal_code, mode, connection_status, last_sync_at, last_error, can_publish, can_sync_leads
     from portal_accounts
     where account_id=$1
     order by portal_code`,
    [accountId],
  );
}

export async function getSyncMonitorSnapshot(accountId: string, filters: SyncMonitorFilters = {}) {
  await ensureSeeded();
  const portal = filters.portal && filters.portal !== "all" ? filters.portal : null;
  const status = filters.status && filters.status !== "all" ? filters.status : null;
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(50, Math.max(5, filters.pageSize ?? 20));
  const offset = (page - 1) * pageSize;

  const connections = await getPortalConnectionHealth(accountId);

  const pjParams: unknown[] = [accountId];
  let pjWhere = "j.account_id=$1";
  if (portal && isPortalCode(portal)) {
    pjParams.push(portal);
    pjWhere += ` and j.portal_code=$${pjParams.length}`;
  }
  if (status) {
    pjParams.push(status);
    pjWhere += ` and j.status=$${pjParams.length}`;
  }
  pjWhere += dateClause("j.created_at", filters.from, filters.to, pjParams);

  const publishJobsClean = await sql<{
    id: string;
    portal_code: string;
    listing_id: string;
    portal_listing_id: string | null;
    action: string;
    status: string;
    attempts: number;
    max_attempts: number;
    demo: boolean;
    last_error: string | null;
    created_at: string;
    finished_at: string | null;
    external_listing_id: string | null;
  }>(
    `select j.id, j.portal_code, j.listing_id, j.portal_listing_id, j.action, j.status,
            j.attempts, j.max_attempts, j.demo, j.last_error, j.created_at, j.finished_at,
            pl.external_listing_id
     from portal_publish_jobs j
     left join portal_listings pl on pl.id = j.portal_listing_id
     where ${pjWhere}
     order by j.created_at desc
     limit 200`,
    pjParams,
  );

  const whParams: unknown[] = [accountId];
  let whWhere = "j.account_id=$1";
  if (portal && isPortalCode(portal)) {
    whParams.push(portal);
    whWhere += ` and j.portal_code=$${whParams.length}`;
  }
  if (status) {
    whParams.push(status);
    whWhere += ` and j.status=$${whParams.length}`;
  }
  whWhere += dateClause("j.created_at", filters.from, filters.to, whParams);

  const webhookJobs = await sql<{
    id: string;
    portal_code: string;
    webhook_event_id: string | null;
    channel: string;
    status: string;
    attempts: number;
    max_attempts: number;
    demo: boolean;
    last_error: string | null;
    created_at: string;
    finished_at: string | null;
    processing_status: string | null;
    event_id: string | null;
  }>(
    `select j.id, j.portal_code, j.webhook_event_id, j.channel, j.status, j.attempts,
            j.max_attempts, j.demo, j.last_error, j.created_at, j.finished_at,
            e.processing_status, e.event_id
     from portal_webhook_jobs j
     left join portal_webhook_events e on e.id = j.webhook_event_id
     where ${whWhere}
     order by j.created_at desc
     limit 200`,
    whParams,
  );

  const lastWebhookParams: unknown[] = [accountId];
  let lastWebhookWhere = "account_id=$1";
  if (portal && isPortalCode(portal)) {
    lastWebhookParams.push(portal);
    lastWebhookWhere += ` and portal_code=$${lastWebhookParams.length}`;
  }
  const lastWebhooks = await sql<{
    portal_code: string;
    created_at: string;
    processing_status: string;
    event_id: string | null;
    error_message: string | null;
  }>(
    `select distinct on (portal_code)
       portal_code, created_at, processing_status, event_id, error_message
     from portal_webhook_events
     where ${lastWebhookWhere}
     order by portal_code, created_at desc`,
    lastWebhookParams,
  );

  const counts = {
    pending_publish: publishJobsClean.filter((j) => j.status === "queued" || j.status === "processing")
      .length,
    failed_publish: publishJobsClean.filter((j) => j.status === "failed").length,
    pending_webhook: webhookJobs.filter((j) => j.status === "queued" || j.status === "processing")
      .length,
    failed_webhook: webhookJobs.filter((j) => j.status === "failed").length,
  };

  // Merge job streams for table view
  type Row = {
    kind: "publish" | "webhook";
    id: string;
    portal_code: string;
    status: string;
    attempts: number;
    max_attempts: number;
    demo: boolean;
    last_error: string | null;
    created_at: string;
    external_listing_id: string | null;
    detail: string;
    processing_status: string | null;
  };

  let rows: Row[] = [
    ...publishJobsClean.map((j) => ({
      kind: "publish" as const,
      id: j.id,
      portal_code: j.portal_code,
      status: j.status,
      attempts: j.attempts,
      max_attempts: j.max_attempts,
      demo: j.demo,
      last_error: j.last_error,
      created_at: j.created_at,
      external_listing_id: j.external_listing_id,
      detail: `${j.action}`,
      processing_status: null,
    })),
    ...webhookJobs.map((j) => ({
      kind: "webhook" as const,
      id: j.id,
      portal_code: j.portal_code,
      status: j.status,
      attempts: j.attempts,
      max_attempts: j.max_attempts,
      demo: j.demo,
      last_error: j.last_error,
      created_at: j.created_at,
      external_listing_id: null,
      detail: `${j.channel}${j.event_id ? ` · ${j.event_id}` : ""}`,
      processing_status: j.processing_status,
    })),
  ];

  if (filters.q) {
    const q = filters.q.toLowerCase();
    rows = rows.filter(
      (r) =>
        r.portal_code.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        (r.external_listing_id || "").toLowerCase().includes(q) ||
        (r.last_error || "").toLowerCase().includes(q) ||
        r.detail.toLowerCase().includes(q),
    );
  }

  rows.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  const total = rows.length;
  const pageRows = rows.slice(offset, offset + pageSize);

  return {
    connections,
    counts,
    last_webhooks: lastWebhooks,
    rows: pageRows,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize) || 1),
  };
}

export async function getSyncJobErrorDetail(
  accountId: string,
  kind: "publish" | "webhook",
  jobId: string,
) {
  await ensureSeeded();
  if (kind === "publish") {
    return sqlOne(
      `select j.*, pl.external_listing_id, pl.status as listing_status
       from portal_publish_jobs j
       left join portal_listings pl on pl.id = j.portal_listing_id
       where j.account_id=$1 and j.id=$2`,
      [accountId, jobId],
    );
  }
  return sqlOne(
    `select j.*, e.payload, e.headers_meta, e.processing_status, e.error_message as event_error,
            e.event_id, e.lead_id
     from portal_webhook_jobs j
     left join portal_webhook_events e on e.id = j.webhook_event_id
     where j.account_id=$1 and j.id=$2`,
    [accountId, jobId],
  );
}

/** Re-queue a failed publish job for the same listing/portal/action. */
export async function retryFailedPublishJob(accountId: string, jobId: string) {
  await ensureSeeded();
  const job = await sqlOne<{
    id: string;
    listing_id: string;
    portal_listing_id: string | null;
    portal_code: string;
    action: string;
    status: string;
    demo: boolean;
  }>(`select * from portal_publish_jobs where account_id=$1 and id=$2`, [accountId, jobId]);

  if (!job) return { ok: false as const, error: "not_found" };
  if (job.status !== "failed") return { ok: false as const, error: "not_failed" };
  if (!isPortalCode(job.portal_code)) return { ok: false as const, error: "invalid_portal" };

  const action =
    job.action === "publish" || job.action === "update" || job.action === "delist" || job.action === "retry"
      ? job.action === "retry"
        ? "publish"
        : job.action
      : "publish";

  const enqueued = await enqueuePublishJob({
    accountId,
    listingId: job.listing_id,
    portalListingId: job.portal_listing_id,
    portalCode: job.portal_code as PortalCode,
    action,
    demo: job.demo,
    requestMeta: { retry_of: job.id },
  });
  await processQueuedPublishJobs({ accountId, limit: 5 });
  return { ok: true as const, jobId: enqueued.jobId };
}

/** Re-queue a failed webhook job immediately. */
export async function retryFailedWebhookJob(accountId: string, jobId: string) {
  await ensureSeeded();
  const job = await sqlOne<{
    id: string;
    portal_code: string;
    webhook_event_id: string | null;
    channel: string;
    status: string;
    demo: boolean;
  }>(`select * from portal_webhook_jobs where account_id=$1 and id=$2`, [accountId, jobId]);

  if (!job) return { ok: false as const, error: "not_found" };
  if (job.status !== "failed" && job.status !== "queued") {
    // allow re-queue from failed; if already queued just process
  }
  if (!job.webhook_event_id) return { ok: false as const, error: "missing_event" };
  if (!isPortalCode(job.portal_code)) return { ok: false as const, error: "invalid_portal" };

  if (job.status === "failed") {
    await sql(
      `update portal_webhook_jobs
       set status='queued', available_at=now(), last_error=null, updated_at=now()
       where id=$1 and account_id=$2`,
      [job.id, accountId],
    );
    await sql(
      `update portal_webhook_events
       set processing_status='queued', error_message=null
       where id=$1`,
      [job.webhook_event_id],
    );
  } else {
    await enqueueWebhookJob({
      accountId,
      portalCode: job.portal_code as PortalCode,
      webhookEventId: job.webhook_event_id,
      channel: job.channel as "webhook" | "email" | "api" | "poll",
      demo: job.demo,
      requestMeta: { retry_of: job.id },
    });
  }

  await processQueuedWebhookJobs(5);
  return { ok: true as const, jobId: job.id };
}
