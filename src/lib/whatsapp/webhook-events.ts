/**
 * Phase 9 — WhatsApp webhook event ledger (dedup, status, dead-letter).
 * Never logs raw secrets or full sensitive payloads.
 */
import { createHash } from "node:crypto";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { safeLogMeta } from "@/lib/integrations/portals/pii";
import { logWarn } from "@/lib/observability/logger";

export type WaWebhookEventStatus =
  | "received"
  | "processed"
  | "ignored"
  | "error"
  | "retrying"
  | "dead_letter";

const MAX_ATTEMPTS = 5;

export function hashWebhookPayload(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export function buildProviderEventId(input: {
  phoneNumberId?: string | null;
  wabaId?: string | null;
  messageId?: string | null;
  statusId?: string | null;
  status?: string | null;
  timestamp?: string | null;
}): string | null {
  if (input.messageId?.trim()) {
    return `msg:${input.messageId.trim()}`;
  }
  if (input.statusId?.trim() && input.status?.trim()) {
    return `st:${input.statusId.trim()}:${input.status.trim()}:${input.timestamp || "0"}`;
  }
  return null;
}

/**
 * Insert or reclaim a ledger row. Returns null when this provider_event_id
 * was already processed successfully (caller should skip duplicate work).
 */
export async function beginWebhookEvent(input: {
  accountId: string | null;
  connectionId?: string | null;
  phoneNumberId?: string | null;
  wabaId?: string | null;
  providerEventId: string | null;
  payloadHash: string;
  detail?: Record<string, unknown>;
}): Promise<{ id: string; duplicate: boolean; status: WaWebhookEventStatus } | null> {
  await ensureSeeded();
  const providerEventId = input.providerEventId?.trim() || null;

  if (providerEventId) {
    const existing = await sqlOne<{
      id: string;
      status: WaWebhookEventStatus;
      attempt_count: number;
    }>(
      `select id, status, attempt_count from wa_webhook_events
       where provider_event_id = $1
       limit 1`,
      [providerEventId],
    );
    if (existing) {
      if (existing.status === "processed" || existing.status === "ignored") {
        return { id: existing.id, duplicate: true, status: existing.status };
      }
      if (existing.status === "dead_letter") {
        return { id: existing.id, duplicate: true, status: existing.status };
      }
      // Retryable: bump attempt and continue processing.
      if (existing.attempt_count >= MAX_ATTEMPTS) {
        await sql(
          `update wa_webhook_events
           set status = 'dead_letter', last_error = 'max_attempts_exceeded',
               processed_at = coalesce(processed_at, now())
           where id = $1`,
          [existing.id],
        );
        return { id: existing.id, duplicate: true, status: "dead_letter" };
      }
      await sql(
        `update wa_webhook_events
         set status = 'retrying', attempt_count = attempt_count + 1,
             account_id = coalesce($2::uuid, account_id),
             connection_id = coalesce($3::uuid, connection_id)
         where id = $1`,
        [existing.id, input.accountId, input.connectionId ?? null],
      );
      return { id: existing.id, duplicate: false, status: "retrying" };
    }
  }

  try {
    const row = await sqlOne<{ id: string; status: WaWebhookEventStatus }>(
      `insert into wa_webhook_events
         (account_id, connection_id, phone_number_id, waba_id, provider_event_id,
          payload_hash, status, detail, attempt_count)
       values ($1,$2,$3,$4,$5,$6,'received',$7::jsonb,1)
       returning id, status`,
      [
        input.accountId,
        input.connectionId ?? null,
        input.phoneNumberId ?? null,
        input.wabaId ?? null,
        providerEventId,
        input.payloadHash,
        JSON.stringify(safeLogMeta(input.detail || {})),
      ],
    );
    if (!row) return null;
    return { id: row.id, duplicate: false, status: row.status };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    // Unique violation → treat as duplicate race.
    if (providerEventId && /unique|duplicate|23505/i.test(msg)) {
      const existing = await sqlOne<{ id: string; status: WaWebhookEventStatus }>(
        `select id, status from wa_webhook_events where provider_event_id = $1`,
        [providerEventId],
      );
      if (existing) {
        return {
          id: existing.id,
          duplicate: existing.status === "processed" || existing.status === "ignored",
          status: existing.status,
        };
      }
    }
    logWarn("wa.webhook_events.begin_failed", {
      account_id: input.accountId,
      provider_event_id: providerEventId,
      error: msg.slice(0, 200),
    });
    // Fail closed for ledger insert: caller must not claim success.
    throw e;
  }
}

export async function completeWebhookEvent(input: {
  id: string;
  status: Extract<WaWebhookEventStatus, "processed" | "ignored" | "error" | "dead_letter">;
  lastError?: string | null;
  detail?: Record<string, unknown>;
}) {
  await ensureSeeded();
  try {
    await sql(
      `update wa_webhook_events set
         status = $2,
         last_error = $3,
         detail = case
           when $4::text is null then detail
           else coalesce(detail, '{}'::jsonb) || $4::jsonb
         end,
         processed_at = case when $2 in ('processed','ignored','dead_letter') then now() else processed_at end
       where id = $1`,
      [
        input.id,
        input.status,
        input.lastError?.slice(0, 500) ?? null,
        input.detail ? JSON.stringify(safeLogMeta(input.detail)) : null,
      ],
    );
  } catch (e) {
    logWarn("wa.webhook_events.complete_failed", {
      event_id: input.id,
      status: input.status,
      error: e instanceof Error ? e.message.slice(0, 200) : "complete_failed",
    });
    throw e;
  }
}

export async function listDeadLetterWebhookEvents(limit = 50) {
  await ensureSeeded();
  return sql<{
    id: string;
    account_id: string | null;
    provider_event_id: string | null;
    last_error: string | null;
    attempt_count: number;
    created_at: string;
  }>(
    `select id, account_id, provider_event_id, last_error, attempt_count, created_at::text
     from wa_webhook_events
     where status = 'dead_letter'
     order by created_at desc
     limit $1`,
    [Math.min(200, Math.max(1, limit))],
  );
}
