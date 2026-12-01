import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { ingestPortalLead, type LeadIngestChannel } from "./lead-ingest";
import type { PortalCode } from "./types";
import { isPortalCode } from "./types";

export async function enqueueWebhookJob(input: {
  accountId?: string | null;
  portalCode: PortalCode;
  webhookEventId: string;
  channel?: LeadIngestChannel | "poll";
  demo?: boolean;
  requestMeta?: Record<string, unknown>;
  delayMs?: number;
}) {
  await ensureSeeded();
  const availableAt =
    input.delayMs && input.delayMs > 0
      ? new Date(Date.now() + input.delayMs).toISOString()
      : new Date().toISOString();

  const row = await sqlOne<{ id: string }>(
    `insert into portal_webhook_jobs
      (account_id, portal_code, webhook_event_id, channel, status, demo, request_meta, available_at)
     values ($1,$2,$3,$4,'queued',$5,$6::jsonb,$7::timestamptz)
     returning id`,
    [
      input.accountId ?? null,
      input.portalCode,
      input.webhookEventId,
      input.channel || "webhook",
      Boolean(input.demo),
      JSON.stringify(input.requestMeta ?? {}),
      availableAt,
    ],
  );
  return row!.id;
}

/**
 * Process queued webhook jobs. Safe DB-backed worker (no Redis).
 * Used after ingest enqueue and for retry sweeps.
 */
export async function processQueuedWebhookJobs(limit = 20, opts?: { skipReclaim?: boolean }) {
  await ensureSeeded();
  if (!opts?.skipReclaim) {
    const { reclaimStaleJobs } = await import("@/lib/jobs/recovery");
    await reclaimStaleJobs({ queues: ["portal_webhook_jobs"] });
  }
  const jobs = await sql<{
    id: string;
    account_id: string | null;
    portal_code: string;
    webhook_event_id: string;
    channel: string;
    attempts: number;
    max_attempts: number;
    demo: boolean;
  }>(
    `update portal_webhook_jobs
     set status='processing', attempts=attempts+1, started_at=now(), updated_at=now()
     where id in (
       select id from portal_webhook_jobs
       where status='queued' and available_at <= now()
       order by created_at asc
       limit $1
       for update skip locked
     )
     returning id, account_id, portal_code, webhook_event_id, channel, attempts, max_attempts, demo`,
    [limit],
  );

  const results = [];
  for (const job of jobs) {
    if (!isPortalCode(job.portal_code)) continue;

    const event = await sqlOne<{
      id: string;
      payload: Record<string, unknown>;
      headers_meta: Record<string, unknown> | null;
      account_id: string | null;
      processing_status: string;
    }>(`select * from portal_webhook_events where id=$1`, [job.webhook_event_id]);

    if (!event) {
      await failJob(job.id, "webhook_event_missing");
      results.push({ jobId: job.id, ok: false });
      continue;
    }

    if (event.processing_status === "processed" || event.processing_status === "duplicate") {
      await sql(
        `update portal_webhook_jobs
         set status='completed', finished_at=now(), updated_at=now(),
             result_meta=$2::jsonb
         where id=$1`,
        [job.id, JSON.stringify({ skipped: true, status: event.processing_status })],
      );
      results.push({ jobId: job.id, ok: true, skipped: true });
      continue;
    }

    await sql(
      `update portal_webhook_events set processing_status='processing' where id=$1`,
      [event.id],
    );

    const headers: Record<string, string> = {};
    if (event.headers_meta && typeof event.headers_meta === "object") {
      for (const [k, v] of Object.entries(event.headers_meta)) {
        if (typeof v === "string") headers[k] = v;
      }
    }

    try {
      const channel =
        job.channel === "email" || job.channel === "api" || job.channel === "webhook"
          ? job.channel
          : "api";
      const result = await ingestPortalLead({
        portalCode: job.portal_code,
        payload: event.payload,
        headers,
        accountIdHint: event.account_id || job.account_id,
        accountSlugHint:
          typeof event.payload._account_slug === "string"
            ? String(event.payload._account_slug)
            : null,
        channel,
        existingEventId: event.id,
        skipEventInsert: true,
      });

      if (!result.ok && result.error === "account_unresolved") {
        await retryOrFail(job, result.error);
        results.push({ jobId: job.id, ok: false, error: result.error });
        continue;
      }

      await sql(
        `update portal_webhook_jobs
         set status='completed', finished_at=now(), updated_at=now(), result_meta=$2::jsonb,
             account_id=coalesce(account_id,$3)
         where id=$1`,
        [
          job.id,
          JSON.stringify(result),
          result.ok ? result.accountId ?? null : job.account_id,
        ],
      );
      results.push({ jobId: job.id, ok: result.ok, result });
    } catch (err) {
      const message = err instanceof Error ? err.message : "webhook_job_failed";
      await retryOrFail(job, message);
      results.push({ jobId: job.id, ok: false, error: message });
    }
  }
  return results;
}

async function failJob(jobId: string, message: string) {
  await sql(
    `update portal_webhook_jobs
     set status='failed', last_error=$2, finished_at=now(), updated_at=now()
     where id=$1`,
    [jobId, message],
  );
}

async function retryOrFail(
  job: { id: string; attempts: number; max_attempts: number; webhook_event_id: string },
  message: string,
) {
  if (job.attempts < job.max_attempts) {
    const delayMs = Math.min(60_000, 2 ** job.attempts * 1000);
    const availableAt = new Date(Date.now() + delayMs).toISOString();
    await sql(
      `update portal_webhook_jobs
       set status='queued', last_error=$2, available_at=$3::timestamptz, updated_at=now()
       where id=$1`,
      [job.id, message, availableAt],
    );
    await sql(
      `update portal_webhook_events set processing_status='retrying', error_message=$2 where id=$1`,
      [job.webhook_event_id, message],
    );
  } else {
    await failJob(job.id, message);
    await sql(
      `update portal_webhook_events
       set processing_status='failed', error_message=$2, processed_at=now()
       where id=$1`,
      [job.webhook_event_id, message],
    );
  }
}
