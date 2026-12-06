import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { acquireWorkerLease, releaseWorkerLease } from "@/lib/jobs/worker-lease";
import { getActivePrice } from "@/lib/communications/pricing";
import { reserveWallet, releaseWallet } from "@/lib/communications/wallet";
import { assertRecipientEligible } from "@/lib/voice/compliance";
import { maskPhone, phoneFingerprint } from "@/lib/voice/phone";
import {
  assertVoiceDialAllowed,
  getVoiceProvider,
  type VoiceCredentials,
} from "@/lib/voice/provider";
import { voiceCertificationDryRun } from "@/lib/voice/env";
import { decryptPortalCredentials } from "@/lib/integrations/portals/crypto";
import type { NormalizedCallEvent, VoiceCallStatus } from "@/lib/voice/types";
import { syncCallActivityToCrm } from "@/lib/voice/crm-sync";

async function loadProviderCreds(
  accountId: string,
  providerId: string,
): Promise<VoiceCredentials> {
  const { exotelEnvCredentials } = await import("@/lib/voice/env");
  const envFallback =
    providerId === "exotel" ? (exotelEnvCredentials() as VoiceCredentials) : {};

  const row = await sqlOne<{ secret_encrypted: string | null; public_config: Record<string, unknown> }>(
    `select secret_encrypted, public_config from voice_provider_credentials
     where provider_id = $1 and status in ('configured','verified')
       and (account_id = $2 or (account_id is null and scope = 'platform'))
     order by case when account_id = $2 then 0 else 1 end
     limit 1`,
    [providerId, accountId],
  );
  if (!row?.secret_encrypted) {
    return { ...envFallback, ...(row?.public_config as VoiceCredentials) };
  }
  try {
    const secrets = decryptPortalCredentials(row.secret_encrypted) || {};
    return { ...envFallback, ...((row.public_config || {}) as VoiceCredentials), ...secrets };
  } catch {
    return { ...envFallback, ...(row.public_config as VoiceCredentials) };
  }
}

function unitCostPaise(price: Awaited<ReturnType<typeof getActivePrice>>) {
  if (!price) return 0;
  const base = price.providerPaise + price.markupPaise;
  return base + Math.round((base * price.taxBps) / 10000);
}

export async function createVoiceCallRecord(input: {
  accountId: string;
  campaignId?: string | null;
  recipientId?: string | null;
  leadId?: string | null;
  providerId: string;
  idempotencyKey: string;
  direction: "outbound" | "click_to_call" | "transfer";
  agentUserId?: string | null;
  toMasked: string;
  fromMasked?: string | null;
  phoneNormalized?: string | null;
}) {
  await ensureSeeded();
  const existing = await sqlOne<{ id: string; status: string; provider_call_id: string | null }>(
    `select id, status, provider_call_id from voice_calls
     where account_id = $1 and idempotency_key = $2`,
    [input.accountId, input.idempotencyKey],
  );
  if (existing) return existing;

  const fp = input.phoneNormalized ? phoneFingerprint(input.phoneNormalized) : null;

  return sqlOne<{ id: string; status: string; provider_call_id: string | null }>(
    `insert into voice_calls (
      account_id, campaign_id, recipient_id, lead_id, provider_id, idempotency_key,
      direction, status, agent_user_id, to_masked, from_masked, phone_fingerprint
    ) values ($1,$2,$3,$4,$5,$6,$7,'PENDING',$8,$9,$10,$11)
    returning id, status, provider_call_id`,
    [
      input.accountId,
      input.campaignId || null,
      input.recipientId || null,
      input.leadId || null,
      input.providerId,
      input.idempotencyKey,
      input.direction,
      input.agentUserId || null,
      input.toMasked,
      input.fromMasked || null,
      fp,
    ],
  );
}

/** Charge usage exactly once per call (idempotent by call_id). */
export async function settleVoiceUsageOnce(input: {
  accountId: string;
  callId: string;
  campaignId?: string | null;
  providerId: string;
  costPaise: number;
  providerPaise: number;
  platformPaise: number;
  taxPaise: number;
}) {
  await ensureSeeded();
  const existing = await sqlOne<{ id: string }>(
    `select id from voice_usage_records where call_id = $1 limit 1`,
    [input.callId],
  );
  if (existing) return { ok: true as const, duplicate: true };
  await sql(
    `insert into voice_usage_records
      (account_id, call_id, campaign_id, provider_id, units, unit_label,
       provider_paise, platform_paise, tax_paise, total_paise)
     values ($1,$2,$3,$4,1,'attempt',$5,$6,$7,$8)`,
    [
      input.accountId,
      input.callId,
      input.campaignId || null,
      input.providerId,
      input.providerPaise,
      input.platformPaise,
      input.taxPaise,
      input.costPaise,
    ],
  );
  return { ok: true as const, duplicate: false };
}

export async function applyCallStatus(
  callId: string,
  accountId: string,
  status: VoiceCallStatus,
  extra?: {
    providerCallId?: string;
    durationSeconds?: number;
    connectedSeconds?: number;
    failureReason?: string;
    costPaise?: number;
  },
) {
  await ensureSeeded();
  await sql(
    `update voice_calls set
       status = $3,
       provider_call_id = coalesce($4, provider_call_id),
       duration_seconds = coalesce($5, duration_seconds),
       connected_seconds = coalesce($6, connected_seconds),
       failure_reason = coalesce($7, failure_reason),
       cost_paise = case when $8::bigint is null then cost_paise else $8 end,
       started_at = case when $3 in ('INITIATED','RINGING','ANSWERED') and started_at is null then now() else started_at end,
       answered_at = case when $3 in ('ANSWERED','COMPLETED') and answered_at is null then now() else answered_at end,
       ended_at = case when $3 in ('COMPLETED','FAILED','BUSY','NO_ANSWER','CANCELLED') then now() else ended_at end,
       updated_at = now()
     where id = $1 and account_id = $2`,
    [
      callId,
      accountId,
      status,
      extra?.providerCallId || null,
      extra?.durationSeconds ?? null,
      extra?.connectedSeconds ?? null,
      extra?.failureReason || null,
      extra?.costPaise ?? null,
    ],
  );

  const call = await sqlOne<{
    recipient_id: string | null;
    campaign_id: string | null;
    lead_id: string | null;
    agent_user_id: string | null;
  }>(
    `select recipient_id, campaign_id, lead_id, agent_user_id from voice_calls where id = $1`,
    [callId],
  );

  if (call?.recipient_id) {
    await sql(
      `update voice_campaign_recipients set
         status = $2,
         last_call_id = $3,
         attempts = attempts + case when $2 in ('INITIATED','RINGING') then 1 else 0 end,
         updated_at = now(),
         claimed_until = case when $2 in ('COMPLETED','FAILED','BUSY','NO_ANSWER','CANCELLED') then null else claimed_until end
       where id = $1`,
      [call.recipient_id, status, callId],
    );
  }

  if (["COMPLETED", "FAILED", "BUSY", "NO_ANSWER", "CANCELLED"].includes(status)) {
    await syncCallActivityToCrm({
      accountId,
      callId,
      leadId: call?.lead_id || null,
      agentUserId: call?.agent_user_id || null,
      status,
    }).catch(() => undefined);
  }
}

export async function processNormalizedWebhookEvents(
  accountId: string,
  providerId: string,
  events: NormalizedCallEvent[],
) {
  for (const event of events) {
    const call = await sqlOne<{ id: string; account_id: string }>(
      `select id, account_id from voice_calls
       where provider_id = $1 and provider_call_id = $2
       limit 1`,
      [providerId, event.providerCallId],
    );
    if (!call || call.account_id !== accountId) continue;

    if (event.providerEventId) {
      const dup = await sqlOne<{ id: string }>(
        `select id from voice_call_events
         where call_id = $1 and provider_event_id = $2`,
        [call.id, event.providerEventId],
      );
      if (dup) continue;
    }

    await sql(
      `insert into voice_call_events (account_id, call_id, event_type, payload, provider_event_id)
       values ($1,$2,$3,$4::jsonb,$5)`,
      [
        accountId,
        call.id,
        event.rawType || event.status,
        JSON.stringify(event),
        event.providerEventId || null,
      ],
    );

    await applyCallStatus(call.id, accountId, event.status, {
      durationSeconds: event.durationSeconds,
      connectedSeconds: event.connectedSeconds,
    });

    if (event.recordingUrl) {
      await sql(
        `insert into voice_call_recordings (account_id, call_id, provider_url)
         values ($1,$2,$3)`,
        [accountId, call.id, event.recordingUrl],
      );
    }
  }
}

async function dialRecipient(row: {
  id: string;
  account_id: string;
  campaign_id: string;
  lead_id: string | null;
  phone_normalized: string;
  provider_id: string;
  timezone: string;
  calling_hours: Record<string, unknown>;
  mode: string;
  script_text: string | null;
}) {
  const dialGate = assertVoiceDialAllowed();
  if (!dialGate.allowed) {
    return { ok: false, error: dialGate.reason };
  }

  const eligibility = await assertRecipientEligible({
    accountId: row.account_id,
    phone: row.phone_normalized,
    leadId: row.lead_id,
    campaignId: row.campaign_id,
    recipientId: row.id,
    timezone: row.timezone,
    callingHours: row.calling_hours as { start?: string; end?: string; days?: number[] },
  });
  if (!eligibility.eligible) {
    await sql(
      `update voice_campaign_recipients set status = 'EXCLUDED', skip_reason = $2, updated_at = now()
       where id = $1`,
      [row.id, eligibility.reason],
    );
    return { ok: false, error: eligibility.reason };
  }

  const providerId = row.provider_id || "mock";
  const provider = getVoiceProvider(providerId);
  const price = await getActivePrice("call");
  const cost = unitCostPaise(price);
  const dryRun = voiceCertificationDryRun();
  const idempotencyKey = `voice_auto_${row.campaign_id}_${row.id}`;

  // Duplicate dispatch prevention: existing idempotent call for this recipient attempt key
  const prior = await sqlOne<{ id: string; status: string }>(
    `select id, status from voice_calls
     where account_id = $1 and idempotency_key = $2`,
    [row.account_id, idempotencyKey],
  );
  if (prior && !["FAILED", "CANCELLED"].includes(prior.status)) {
    return { ok: false, error: "duplicate_dispatch" };
  }

  let reserved = false;
  if (cost > 0 && !dryRun) {
    const reserve = await reserveWallet({
      accountId: row.account_id,
      amountPaise: cost,
      idempotencyKey: `reserve_${idempotencyKey}`,
      reason: `voice_call:${row.campaign_id}`,
      campaignId: null,
    }).catch(() => null);
    if (!reserve || !("ok" in reserve) || !reserve.ok) {
      return { ok: false, error: "insufficient_wallet" };
    }
    reserved = true;
  }

  const call = await createVoiceCallRecord({
    accountId: row.account_id,
    campaignId: row.campaign_id,
    recipientId: row.id,
    leadId: row.lead_id,
    providerId,
    idempotencyKey,
    direction: "outbound",
    toMasked: maskPhone(row.phone_normalized, false),
    phoneNormalized: row.phone_normalized,
  });
  if (!call) return { ok: false, error: "call_create_failed" };

  const creds = await loadProviderCreds(row.account_id, providerId);
  const effectiveProvider =
    dialGate.mode === "mock" || providerId === "mock" ? getVoiceProvider("mock") : provider;

  const result = await effectiveProvider.initiateCall(creds, {
    to: row.phone_normalized,
    idempotencyKey,
    campaignId: row.campaign_id,
    recipientId: row.id,
    scriptText: row.script_text || undefined,
  });

  if (!result.ok) {
    if (reserved) {
      await releaseWallet({
        accountId: row.account_id,
        amountPaise: cost,
        idempotencyKey: `release_${idempotencyKey}`,
        reason: "voice_call_failed",
      }).catch(() => undefined);
    }
    await applyCallStatus(call.id, row.account_id, "FAILED", {
      failureReason: result.error,
    });
    return { ok: false, error: result.error };
  }

  await applyCallStatus(call.id, row.account_id, "INITIATED", {
    providerCallId: result.providerCallId,
    costPaise: cost,
  });

  if (result.simulated) {
    // Deterministic mock completion path for sandbox
    const status = await effectiveProvider.getCallStatus(creds, result.providerCallId || "");
    const finalStatus = (status.status as VoiceCallStatus) || "COMPLETED";
    await applyCallStatus(call.id, row.account_id, finalStatus, {
      durationSeconds: finalStatus === "COMPLETED" ? 45 : 0,
      connectedSeconds: finalStatus === "COMPLETED" ? 40 : 0,
    });
    if (!dryRun && cost > 0) {
      await settleVoiceUsageOnce({
        accountId: row.account_id,
        callId: call.id,
        campaignId: row.campaign_id,
        providerId,
        costPaise: cost,
        providerPaise: price?.providerPaise || 0,
        platformPaise: price?.markupPaise || 0,
        taxPaise: price
          ? Math.round(((price.providerPaise + price.markupPaise) * price.taxBps) / 10000)
          : 0,
      });
    }
  }

  return { ok: true, callId: call.id, simulated: result.simulated };
}

export async function dispatchVoiceCampaignBatch(limit = 20) {
  await ensureSeeded();
  const lease = await acquireWorkerLease({ leaseName: "voice_dispatch", ttlSeconds: 90 });
  if (!lease.ok) return { skipped: true as const, reason: "lease_held" as const };

  try {
    // Promote due scheduled campaigns
    await sql(
      `update voice_campaigns set status = 'QUEUED', updated_at = now()
       where status = 'SCHEDULED' and starts_at is not null and starts_at <= now()`,
    );
    await sql(
      `update voice_campaigns set status = 'RUNNING', updated_at = now()
       where status in ('READY','QUEUED')`,
    );

    const due = await sql<{
      id: string;
      account_id: string;
      campaign_id: string;
      lead_id: string | null;
      phone_normalized: string;
      provider_id: string;
      timezone: string;
      calling_hours: Record<string, unknown>;
      mode: string;
      script_text: string | null;
      max_concurrent: number;
      daily_call_limit: number;
      max_attempts: number;
    }>(
      `select r.id, r.account_id, r.campaign_id, r.lead_id, r.phone_normalized,
              coalesce(c.provider_id, 'mock') as provider_id,
              c.timezone, c.calling_hours, c.mode, c.max_concurrent, c.daily_call_limit, c.max_attempts,
              s.main_message as script_text
       from voice_campaign_recipients r
       join voice_campaigns c on c.id = r.campaign_id
       left join voice_scripts s on s.id = c.script_id
       where c.status = 'RUNNING'
         and c.mode in ('automated', 'ivr')
         and r.status in ('PENDING', 'QUEUED', 'BUSY', 'NO_ANSWER')
         and r.attempts < c.max_attempts
         and (r.next_attempt_at is null or r.next_attempt_at <= now())
       order by r.created_at asc
       limit $1`,
      [limit],
    );

    let dialed = 0;
    let failed = 0;
    for (const row of due) {
      // Concurrency guard per campaign
      const active = await sqlOne<{ c: number }>(
        `select count(*)::int as c from voice_calls
         where campaign_id = $1 and status in ('PENDING','QUEUED','INITIATED','RINGING','ANSWERED')
           and created_at >= now() - interval '1 hour'`,
        [row.campaign_id],
      );
      if ((active?.c || 0) >= row.max_concurrent) continue;

      const today = await sqlOne<{ c: number }>(
        `select count(*)::int as c from voice_calls
         where campaign_id = $1 and created_at >= date_trunc('day', now() at time zone 'Asia/Kolkata')`,
        [row.campaign_id],
      );
      if ((today?.c || 0) >= row.daily_call_limit) continue;

      await sql(
        `update voice_campaign_recipients set status = 'QUEUED', updated_at = now() where id = $1`,
        [row.id],
      );
      const result = await dialRecipient(row);
      if (result.ok) dialed += 1;
      else {
        failed += 1;
        if (result.error && ["BUSY", "NO_ANSWER", "FAILED"].includes(String(result.error))) {
          await sql(
            `update voice_campaign_recipients set
               next_attempt_at = now() + (select (retry_interval_minutes || ' minutes')::interval from voice_campaigns where id = $2),
               updated_at = now()
             where id = $1`,
            [row.id, row.campaign_id],
          );
        }
      }
    }

    // Complete campaigns with no pending work
    await sql(
      `update voice_campaigns c set status = 'COMPLETED', updated_at = now()
       where c.status = 'RUNNING'
         and not exists (
           select 1 from voice_campaign_recipients r
           where r.campaign_id = c.id
             and r.status in ('PENDING','QUEUED','CLAIMED','INITIATED','RINGING','ANSWERED')
             and r.attempts < c.max_attempts
         )`,
    );

    await releaseWorkerLease({
      leaseName: "voice_dispatch",
      holderId: lease.holderId,
      result: { dialed, failed, scanned: due.length },
    });
    return { skipped: false as const, dialed, failed, scanned: due.length };
  } catch (err) {
    await releaseWorkerLease({
      leaseName: "voice_dispatch",
      holderId: lease.holderId,
      result: { error: err instanceof Error ? err.message : "error" },
    });
    throw err;
  }
}
