/**
 * Shared stale-job reclaim + observability for DB-backed queues.
 * Workers crash mid-processing leave rows in `processing`; reclaim after TTL.
 */
import { ensureSeeded, sql } from "@/lib/db";
import { logInfo, logWarn } from "@/lib/observability/logger";

export const DEFAULT_STALE_PROCESSING_MINUTES = 15;

export type JobQueueName =
  | "portal_publish_jobs"
  | "portal_webhook_jobs"
  | "automation_jobs";

const QUEUE_TABLE: Record<JobQueueName, string> = {
  portal_publish_jobs: "portal_publish_jobs",
  portal_webhook_jobs: "portal_webhook_jobs",
  automation_jobs: "automation_jobs",
};

/**
 * Reclaim jobs stuck in `processing` longer than staleMinutes.
 * Sets status back to `queued`, bumps attempts, applies short backoff.
 * Does not claim work — next worker uses SKIP LOCKED claim paths.
 */
export async function reclaimStaleJobs(opts?: {
  queues?: JobQueueName[];
  staleMinutes?: number;
  accountId?: string;
}) {
  await ensureSeeded();
  const queues = opts?.queues ?? [
    "portal_publish_jobs",
    "portal_webhook_jobs",
    "automation_jobs",
  ];
  const staleMinutes = Math.max(
    1,
    opts?.staleMinutes ??
      Number(process.env.JOB_STALE_MINUTES || DEFAULT_STALE_PROCESSING_MINUTES),
  );

  const summary: Record<string, number> = {};

  for (const queue of queues) {
    const table = QUEUE_TABLE[queue];
    const params: unknown[] = [staleMinutes];
    let accountClause = "";
    if (opts?.accountId) {
      params.push(opts.accountId);
      accountClause = ` and account_id = $${params.length}`;
    }

    // Only reclaim when attempts remain below max_attempts when column exists.
    // All three tables have attempts + max_attempts.
    const rows = await sql<{ id: string }>(
      `update ${table}
       set status = 'queued',
           last_error = coalesce(last_error, 'reclaimed_stale_processing'),
           available_at = now() + interval '30 seconds',
           updated_at = now(),
           started_at = null
       where status = 'processing'
         and coalesce(started_at, updated_at, created_at) < now() - make_interval(mins => $1::int)
         and attempts < max_attempts
         ${accountClause}
       returning id`,
      params,
    );

    // Exhausted attempts → failed
    const failed = await sql<{ id: string }>(
      `update ${table}
       set status = 'failed',
           last_error = coalesce(last_error, 'stale_processing_max_attempts'),
           finished_at = now(),
           updated_at = now()
       where status = 'processing'
         and coalesce(started_at, updated_at, created_at) < now() - make_interval(mins => $1::int)
         and attempts >= max_attempts
         ${accountClause}
       returning id`,
      params,
    );

    summary[queue] = rows.length;
    summary[`${queue}_failed`] = failed.length;
    if (rows.length || failed.length) {
      logWarn("jobs.stale_reclaim", {
        queue,
        requeued: rows.length,
        failed: failed.length,
        staleMinutes,
        accountId: opts?.accountId ?? null,
      });
    }
  }

  logInfo("jobs.reclaim_sweep", summary);
  return summary;
}

export async function jobQueueStats(accountId?: string) {
  await ensureSeeded();
  const params: unknown[] = [];
  const accountClause = accountId
    ? (() => {
        params.push(accountId);
        return ` and account_id = $1`;
      })()
    : "";

  const [publish, webhook, automation] = await Promise.all([
    sql<{ status: string; n: number }>(
      `select status, count(*)::int as n from portal_publish_jobs where 1=1${accountClause} group by status`,
      params,
    ),
    sql<{ status: string; n: number }>(
      `select status, count(*)::int as n from portal_webhook_jobs where 1=1${accountClause} group by status`,
      params,
    ),
    sql<{ status: string; n: number }>(
      `select status, count(*)::int as n from automation_jobs where 1=1${accountClause} group by status`,
      params,
    ),
  ]);

  return { portal_publish_jobs: publish, portal_webhook_jobs: webhook, automation_jobs: automation };
}
