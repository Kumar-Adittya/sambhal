import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { canUseFeature } from "@/lib/billing/tenant-entitlements";
import { assertRecipientEligible } from "@/lib/voice/compliance";
import { maskPhone } from "@/lib/voice/phone";
import {
  applyCallStatus,
  createVoiceCallRecord,
} from "@/lib/voice/engine";
import {
  assertVoiceDialAllowed,
  getVoiceProvider,
  type VoiceCredentials,
} from "@/lib/voice/provider";
import { decryptPortalCredentials } from "@/lib/integrations/portals/crypto";
import { getActivePrice } from "@/lib/communications/pricing";
import { reserveWallet, releaseWallet } from "@/lib/communications/wallet";
import { syncCallActivityToCrm } from "@/lib/voice/crm-sync";
import { voiceCertificationDryRun } from "@/lib/voice/env";
import type { VoiceDisposition } from "@/lib/voice/types";

const CLAIM_TTL_MINUTES = 15;

async function loadCreds(accountId: string, providerId: string): Promise<VoiceCredentials> {
  const row = await sqlOne<{ secret_encrypted: string | null; public_config: Record<string, unknown> }>(
    `select secret_encrypted, public_config from voice_provider_credentials
     where provider_id = $1 and status in ('configured','verified')
       and (account_id = $2 or (account_id is null and scope = 'platform'))
     order by case when account_id = $2 then 0 else 1 end
     limit 1`,
    [providerId, accountId],
  );
  const secrets = row?.secret_encrypted
    ? decryptPortalCredentials(row.secret_encrypted) || {}
    : {};
  return { ...((row?.public_config || {}) as VoiceCredentials), ...secrets };
}

export async function claimNextRecipient(input: {
  accountId: string;
  userId: string;
  campaignId?: string | null;
}) {
  await ensureSeeded();
  const gate = await canUseFeature(input.accountId, "agent_calling");
  if (!gate.allowed) throw new Error(gate.reason || "agent_calling required");

  // Release expired claims
  await sql(
    `update voice_campaign_recipients set
       status = 'PENDING', claimed_by_user_id = null, claimed_until = null, updated_at = now()
     where account_id = $1 and status = 'CLAIMED'
       and (claimed_until is null or claimed_until < now())`,
    [input.accountId],
  );

  const params: unknown[] = [input.accountId, input.userId];
  let campaignFilter = "";
  if (input.campaignId) {
    params.push(input.campaignId);
    campaignFilter = `and r.campaign_id = $${params.length}`;
  }

  // Prefer already claimed by this agent
  const mine = await sqlOne<Record<string, unknown>>(
    `select r.*, c.name as campaign_name, c.timezone, c.calling_hours, c.provider_id,
            l.status as lead_status, l.preferred_location, l.interested_type, l.budget_max
     from voice_campaign_recipients r
     join voice_campaigns c on c.id = r.campaign_id
     left join leads l on l.id = r.lead_id
     where r.account_id = $1
       and r.claimed_by_user_id = $2
       and r.status = 'CLAIMED'
       and r.claimed_until > now()
       and c.status in ('READY','QUEUED','RUNNING','PAUSED')
       and c.mode = 'agent_assisted'
       ${campaignFilter}
     order by r.claimed_until asc
     limit 1`,
    params,
  );
  if (mine) return enrichRecipient(mine, input.userId);

  const candidateParams: unknown[] = [input.accountId, input.userId];
  let candidateCampaignFilter = "";
  if (input.campaignId) {
    candidateParams.push(input.campaignId);
    candidateCampaignFilter = `and r2.campaign_id = $${candidateParams.length}`;
  }
  const candidate = await sqlOne<{ id: string }>(
    `select r2.id from voice_campaign_recipients r2
     join voice_campaigns c on c.id = r2.campaign_id
     left join voice_agent_assignments a
       on a.campaign_id = c.id and a.user_id = $2 and a.active is true
     where r2.account_id = $1
       and r2.status = 'PENDING'
       and c.status in ('READY','QUEUED','RUNNING')
       and c.mode = 'agent_assisted'
       and (not exists (
             select 1 from voice_agent_assignments aa where aa.campaign_id = c.id and aa.active is true
           ) or a.user_id is not null)
       ${candidateCampaignFilter}
     order by r2.created_at asc
     limit 1`,
    candidateParams,
  );
  if (!candidate) return null;

  const claimed = await sqlOne<Record<string, unknown>>(
    `update voice_campaign_recipients set
       status = 'CLAIMED',
       claimed_by_user_id = $2,
       claimed_until = now() + ($3::text || ' minutes')::interval,
       updated_at = now()
     where id = $4 and account_id = $1 and status = 'PENDING'
     returning *`,
    [input.accountId, input.userId, String(CLAIM_TTL_MINUTES), candidate.id],
  );

  if (!claimed) return null;

  const full = await sqlOne<Record<string, unknown>>(
    `select r.*, c.name as campaign_name, c.timezone, c.calling_hours, c.provider_id,
            l.status as lead_status, l.preferred_location, l.interested_type, l.budget_max
     from voice_campaign_recipients r
     join voice_campaigns c on c.id = r.campaign_id
     left join leads l on l.id = r.lead_id
     where r.id = $1`,
    [claimed.id],
  );
  return full ? enrichRecipient(full, input.userId) : null;
}

function enrichRecipient(
  row: Record<string, unknown>,
  userId: string,
): Record<string, unknown> & { phone_display: string; claimed_by_user_id: string } {
  const canView = true; // permission refined at API layer
  return {
    ...row,
    phone_display: maskPhone(String(row.phone_normalized || row.phone || ""), canView),
    claimed_by_user_id: userId,
  };
}

export async function skipRecipient(input: {
  accountId: string;
  userId: string;
  recipientId: string;
  reason: string;
}) {
  await ensureSeeded();
  await sql(
    `update voice_campaign_recipients set
       status = 'SKIPPED', skip_reason = $3,
       claimed_by_user_id = null, claimed_until = null, updated_at = now()
     where id = $1 and account_id = $2 and claimed_by_user_id = $4`,
    [input.recipientId, input.accountId, input.reason.slice(0, 200), input.userId],
  );
}

export async function initiateAgentClickToCall(input: {
  accountId: string;
  userId: string;
  recipientId: string;
  agentNumber: string;
}) {
  await ensureSeeded();
  const gate = await canUseFeature(input.accountId, "agent_calling");
  if (!gate.allowed) throw new Error(gate.reason || "agent_calling required");

  const dialGate = assertVoiceDialAllowed();
  if (!dialGate.allowed) throw new Error(dialGate.reason);

  const recipient = await sqlOne<{
    id: string;
    campaign_id: string;
    lead_id: string | null;
    phone_normalized: string;
    claimed_by_user_id: string | null;
    provider_id: string;
    timezone: string;
    calling_hours: Record<string, unknown>;
  }>(
    `select r.id, r.campaign_id, r.lead_id, r.phone_normalized, r.claimed_by_user_id,
            coalesce(c.provider_id,'mock') as provider_id, c.timezone, c.calling_hours
     from voice_campaign_recipients r
     join voice_campaigns c on c.id = r.campaign_id
     where r.id = $1 and r.account_id = $2`,
    [input.recipientId, input.accountId],
  );
  if (!recipient) throw new Error("recipient_not_found");
  if (recipient.claimed_by_user_id !== input.userId) throw new Error("not_claimed_by_agent");

  const eligibility = await assertRecipientEligible({
    accountId: input.accountId,
    phone: recipient.phone_normalized,
    leadId: recipient.lead_id,
    campaignId: recipient.campaign_id,
    recipientId: recipient.id,
    timezone: recipient.timezone,
    callingHours: recipient.calling_hours as { start?: string; end?: string; days?: number[] },
  });
  if (!eligibility.eligible) throw new Error(eligibility.reason);

  const providerId =
    dialGate.mode === "mock" ? "mock" : recipient.provider_id || "mock";
  const provider = getVoiceProvider(providerId);
  if (!provider.getSupportedFeatures().click_to_call) {
    throw new Error("provider_lacks_click_to_call");
  }

  const price = await getActivePrice("call");
  const base = price ? price.providerPaise + price.markupPaise : 0;
  const cost = price ? base + Math.round((base * price.taxBps) / 10000) : 0;
  const dryRun = voiceCertificationDryRun();
  const idempotencyKey = `ctc_${recipient.id}_${input.userId}`;

  if (cost > 0 && !dryRun) {
    const reserved = await reserveWallet({
      accountId: input.accountId,
      amountPaise: cost,
      idempotencyKey: `reserve_${idempotencyKey}`,
      reason: `voice_ctc:${recipient.campaign_id}`,
    });
    if (!reserved.ok) throw new Error("insufficient_wallet");
  }

  const call = await createVoiceCallRecord({
    accountId: input.accountId,
    campaignId: recipient.campaign_id,
    recipientId: recipient.id,
    leadId: recipient.lead_id,
    providerId,
    idempotencyKey,
    direction: "click_to_call",
    agentUserId: input.userId,
    toMasked: maskPhone(recipient.phone_normalized, false),
    fromMasked: maskPhone(input.agentNumber, false),
    phoneNormalized: recipient.phone_normalized,
  });
  if (!call) throw new Error("call_create_failed");

  const creds = await loadCreds(input.accountId, providerId);
  const result = await provider.initiateClickToCall(creds, {
    agentNumber: input.agentNumber,
    customerNumber: recipient.phone_normalized,
    idempotencyKey,
  });

  if (!result.ok) {
    if (cost > 0 && !dryRun) {
      await releaseWallet({
        accountId: input.accountId,
        amountPaise: cost,
        idempotencyKey: `release_${idempotencyKey}`,
        reason: "voice_ctc_failed",
      }).catch(() => undefined);
    }
    await applyCallStatus(call.id, input.accountId, "FAILED", {
      failureReason: result.error,
    });
    throw new Error(result.error || "call_failed");
  }

  await applyCallStatus(call.id, input.accountId, "INITIATED", {
    providerCallId: result.providerCallId,
    costPaise: cost,
  });

  if (result.simulated) {
    await applyCallStatus(call.id, input.accountId, "ANSWERED");
  }

  return { callId: call.id, providerCallId: result.providerCallId, simulated: result.simulated };
}

export async function saveDisposition(input: {
  accountId: string;
  userId: string;
  callId: string;
  disposition: VoiceDisposition;
  notes?: string;
  followUpAt?: string | null;
  leadStatus?: string | null;
}) {
  await ensureSeeded();
  const call = await sqlOne<{
    id: string;
    recipient_id: string | null;
    lead_id: string | null;
  }>(
    `select id, recipient_id, lead_id from voice_calls
     where id = $1 and account_id = $2`,
    [input.callId, input.accountId],
  );
  if (!call) throw new Error("call_not_found");

  await sql(
    `insert into voice_call_dispositions
      (account_id, call_id, recipient_id, lead_id, agent_user_id, disposition, notes)
     values ($1,$2,$3,$4,$5,$6,$7)`,
    [
      input.accountId,
      call.id,
      call.recipient_id,
      call.lead_id,
      input.userId,
      input.disposition,
      input.notes || null,
    ],
  );

  if (input.followUpAt) {
    await sql(
      `insert into voice_followups
        (account_id, call_id, lead_id, agent_user_id, due_at, notes, status)
       values ($1,$2,$3,$4,$5::timestamptz,$6,'open')`,
      [
        input.accountId,
        call.id,
        call.lead_id,
        input.userId,
        input.followUpAt,
        input.notes || null,
      ],
    );
  }

  if (call.recipient_id) {
    await sql(
      `update voice_campaign_recipients set
         status = 'COMPLETED',
         claimed_by_user_id = null,
         claimed_until = null,
         updated_at = now()
       where id = $1`,
      [call.recipient_id],
    );
  }

  if (input.leadStatus && call.lead_id) {
    await sql(`update leads set status = $3, updated_at = now() where account_id = $1 and id = $2`, [
      input.accountId,
      call.lead_id,
      input.leadStatus,
    ]);
  }

  await syncCallActivityToCrm({
    accountId: input.accountId,
    callId: call.id,
    leadId: call.lead_id,
    agentUserId: input.userId,
    status: "COMPLETED",
    disposition: input.disposition,
    notes: input.notes,
  });

  return { ok: true };
}

export async function listCallHistory(
  accountId: string,
  options?: { campaignId?: string; limit?: number },
) {
  await ensureSeeded();
  const limit = Math.min(200, Math.max(1, options?.limit ?? 50));
  const params: unknown[] = [accountId];
  let filter = "";
  if (options?.campaignId) {
    params.push(options.campaignId);
    filter = `and c.campaign_id = $${params.length}`;
  }
  params.push(limit);
  return sql(
    `select c.id, c.campaign_id, c.lead_id, c.status, c.direction, c.duration_seconds,
            c.connected_seconds, c.cost_paise, c.to_masked, c.agent_user_id, c.created_at,
            c.provider_id, vc.name as campaign_name,
            d.disposition, d.notes as disposition_notes
     from voice_calls c
     left join voice_campaigns vc on vc.id = c.campaign_id
     left join lateral (
       select disposition, notes from voice_call_dispositions
       where call_id = c.id order by created_at desc limit 1
     ) d on true
     where c.account_id = $1 ${filter}
     order by c.created_at desc
     limit $${params.length}`,
    params,
  );
}
