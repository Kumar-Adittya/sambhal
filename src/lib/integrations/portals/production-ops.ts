import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { validatePortalEnvironment } from "./env-validation";
import { listPortalCapabilityMatrices } from "./capability-registry";
import { safeLogMeta } from "./pii";
import type { PortalCode } from "./types";

export async function ensureRetentionDefaults(accountId: string) {
  await ensureSeeded();
  await sql(
    `insert into portal_data_retention (account_id) values ($1)
     on conflict (account_id) do nothing`,
    [accountId],
  );
}

export async function getOperationalHealth(accountId: string) {
  await ensureSeeded();
  await ensureRetentionDefaults(accountId);
  const env = validatePortalEnvironment();

  const [connections, failedJobs, deadLetters, tokenAlerts, lastWebhooks] = await Promise.all([
    sql<{
      portal_code: string;
      connection_status: string;
      mode: string;
      token_expires_at: string | null;
      last_connection_test_at: string | null;
      last_connection_test_ok: boolean | null;
      last_error: string | null;
    }>(
      `select portal_code, connection_status, mode, token_expires_at,
              last_connection_test_at, last_connection_test_ok, last_error
       from portal_accounts where account_id=$1 order by portal_code`,
      [accountId],
    ),
    sqlOne<{ publish_failed: number; webhook_failed: number }>(
      `select
         (select count(*)::int from portal_publish_jobs where account_id=$1 and status='failed') as publish_failed,
         (select count(*)::int from portal_webhook_jobs where account_id=$1 and status='failed') as webhook_failed`,
      [accountId],
    ),
    sql<{ id: string; portal_code: string; job_kind: string; last_error: string | null; attempts: number; created_at: string }>(
      `select id, portal_code, job_kind, last_error, attempts, created_at
       from portal_dead_letter_jobs
       where account_id=$1 and resolved=false
       order by created_at desc limit 20`,
      [accountId],
    ),
    sql<{ portal_code: string; token_expires_at: string }>(
      `select portal_code, token_expires_at::text as token_expires_at
       from portal_accounts
       where account_id=$1 and token_expires_at is not null
         and token_expires_at < now() + interval '7 days'
       order by token_expires_at asc`,
      [accountId],
    ),
    sql<{ portal_code: string; created_at: string; processing_status: string }>(
      `select distinct on (portal_code) portal_code, created_at::text as created_at, processing_status
       from portal_webhook_events
       where account_id=$1
       order by portal_code, created_at desc`,
      [accountId],
    ),
  ]);

  return {
    environment: env,
    connections,
    failed_jobs: {
      publish: failedJobs?.publish_failed ?? 0,
      webhook: failedJobs?.webhook_failed ?? 0,
    },
    dead_letters: deadLetters,
    token_expiry_alerts: tokenAlerts,
    last_webhooks: lastWebhooks,
    capability_summary: listPortalCapabilityMatrices().map((m) => ({
      portal_code: m.portal_code,
      production_ready: m.production_ready,
      adapter_class: m.adapter_class,
    })),
  };
}

/** Sweep failed jobs past max attempts into dead-letter (idempotent). */
export async function sweepDeadLetterJobs(accountId?: string) {
  await ensureSeeded();
  const publish = accountId
    ? await sql<{
        id: string;
        account_id: string;
        portal_code: string;
        attempts: number;
        last_error: string | null;
      }>(
        `select id, account_id, portal_code, attempts, last_error from portal_publish_jobs
         where status='failed' and attempts >= max_attempts and account_id=$1`,
        [accountId],
      )
    : await sql<{
        id: string;
        account_id: string;
        portal_code: string;
        attempts: number;
        last_error: string | null;
      }>(
        `select id, account_id, portal_code, attempts, last_error from portal_publish_jobs
         where status='failed' and attempts >= max_attempts`,
      );

  const webhook = accountId
    ? await sql<{
        id: string;
        account_id: string | null;
        portal_code: string;
        attempts: number;
        last_error: string | null;
      }>(
        `select id, account_id, portal_code, attempts, last_error from portal_webhook_jobs
         where status='failed' and attempts >= max_attempts and account_id=$1`,
        [accountId],
      )
    : await sql<{
        id: string;
        account_id: string | null;
        portal_code: string;
        attempts: number;
        last_error: string | null;
      }>(
        `select id, account_id, portal_code, attempts, last_error from portal_webhook_jobs
         where status='failed' and attempts >= max_attempts`,
      );

  let moved = 0;
  for (const job of publish) {
    const exists = await sqlOne(
      `select id from portal_dead_letter_jobs where source_job_id=$1 and job_kind='publish'`,
      [job.id],
    );
    if (exists) continue;
    await sql(
      `insert into portal_dead_letter_jobs
        (account_id, portal_code, job_kind, source_job_id, payload, last_error, attempts)
       values ($1,$2,'publish',$3,$4::jsonb,$5,$6)`,
      [
        job.account_id,
        job.portal_code,
        job.id,
        JSON.stringify(safeLogMeta({ source: "publish_job" })),
        job.last_error,
        job.attempts,
      ],
    );
    moved += 1;
  }
  for (const job of webhook) {
    const exists = await sqlOne(
      `select id from portal_dead_letter_jobs where source_job_id=$1 and job_kind='webhook'`,
      [job.id],
    );
    if (exists) continue;
    await sql(
      `insert into portal_dead_letter_jobs
        (account_id, portal_code, job_kind, source_job_id, payload, last_error, attempts)
       values ($1,$2,'webhook',$3,$4::jsonb,$5,$6)`,
      [
        job.account_id,
        job.portal_code,
        job.id,
        JSON.stringify(safeLogMeta({ source: "webhook_job" })),
        job.last_error,
        job.attempts,
      ],
    );
    moved += 1;
  }
  return { moved };
}

export async function applyDataRetention(accountId: string) {
  await ensureRetentionDefaults(accountId);
  const prefs = await sqlOne<{
    sync_log_days: number;
    webhook_event_days: number;
    dead_letter_days: number;
  }>(`select sync_log_days, webhook_event_days, dead_letter_days from portal_data_retention where account_id=$1`, [
    accountId,
  ]);
  if (!prefs) return { deleted: 0 };

  await sql(
    `delete from portal_sync_logs
     where account_id=$1 and created_at < now() - ($2::int * interval '1 day')`,
    [accountId, prefs.sync_log_days],
  );
  await sql(
    `delete from portal_webhook_events
     where account_id=$1 and created_at < now() - ($2::int * interval '1 day')`,
    [accountId, prefs.webhook_event_days],
  );
  await sql(
    `delete from portal_dead_letter_jobs
     where account_id=$1 and resolved=true
       and coalesce(resolved_at, created_at) < now() - ($2::int * interval '1 day')`,
    [accountId, prefs.dead_letter_days],
  );
  return { ok: true as const };
}

export function lifecycleLabel(status: string, mode: string): string {
  if (mode === "demo" && status === "demo_mode") return "Demo Mode";
  switch (status) {
    case "not_connected":
      return "Not Configured";
    case "awaiting_credentials":
      return "Credentials Required";
    case "pending_approval":
      return "Awaiting Approval";
    case "testing":
      return "Testing";
    case "connected":
      return "Connected";
    case "partially_connected":
      return "Partially Connected";
    case "error":
      return "Failed";
    case "demo_mode":
      return "Demo Mode";
    default:
      return status;
  }
}

export async function activatePortalIntegration(input: {
  accountId: string;
  portalCode: PortalCode;
  actorUserId?: string | null;
}) {
  await ensureSeeded();
  const row = await sqlOne<{
    credentials_encrypted: string | null;
    last_connection_test_ok: boolean | null;
    connection_status: string;
  }>(
    `select credentials_encrypted, last_connection_test_ok, connection_status
     from portal_accounts where account_id=$1 and portal_code=$2`,
    [input.accountId, input.portalCode],
  );

  if (!row?.credentials_encrypted) {
    return {
      ok: false as const,
      error: "credentials_required",
      message: "Cannot activate without stored credentials.",
    };
  }

  // Never mark Connected without verified live API testing.
  await sql(
    `update portal_accounts set
       connection_status='partially_connected',
       can_sync_leads=true,
       can_publish=false,
       api_available=false,
       production_notes=$3,
       updated_at=now()
     where account_id=$1 and portal_code=$2`,
    [
      input.accountId,
      input.portalCode,
      "Partially connected: credentials stored; live publish disabled until official API verification succeeds.",
    ],
  );

  await sql(
    `insert into portal_audit_logs (account_id, actor_user_id, action, entity_type, entity_id, detail)
     values ($1,$2,'portal.activate','portal_account',$3,$4::jsonb)`,
    [
      input.accountId,
      input.actorUserId ?? null,
      input.portalCode,
      JSON.stringify({
        status: "partially_connected",
        production_ready: false,
        reason: "no_verified_live_api",
      }),
    ],
  );

  return {
    ok: true as const,
    status: "partially_connected" as const,
    production_ready: false as const,
    message:
      "Integration activated as Partially Connected. Live Connected requires verified partner API documentation and a successful authenticated API test.",
  };
}
