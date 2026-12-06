import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { canUseFeature } from "@/lib/billing/tenant-entitlements";
import { listAudienceContacts, parseAudienceFilter, type AudienceFilter } from "@/lib/communications/audience";
import { getActivePrice } from "@/lib/communications/pricing";
import { normalizeVoicePhone } from "@/lib/voice/phone";
import { assertRecipientEligible } from "@/lib/voice/compliance";
import { defaultVoiceProviderId } from "@/lib/voice/env";
import type { VoiceCampaignMode, VoiceCampaignStatus } from "@/lib/voice/types";
import { getVoiceProvider } from "@/lib/voice/provider";

export type CreateVoiceCampaignInput = {
  accountId: string;
  userId?: string | null;
  name: string;
  description?: string;
  objective?: string;
  mode: VoiceCampaignMode;
  timezone?: string;
  startsAt?: string | null;
  endsAt?: string | null;
  callingHours?: Record<string, unknown>;
  dailyCallLimit?: number;
  maxConcurrent?: number;
  maxAttempts?: number;
  retryIntervalMinutes?: number;
  assignmentStrategy?: string;
  providerId?: string;
  options?: Record<string, unknown>;
};

export async function assertCanUseCallCampaigns(accountId: string) {
  const gate = await canUseFeature(accountId, "call_campaigns");
  if (!gate.allowed) {
    return { allowed: false as const, reason: gate.reason || "call_campaigns entitlement required" };
  }
  return { allowed: true as const };
}

export async function assertModeEntitlement(accountId: string, mode: VoiceCampaignMode) {
  if (mode === "agent_assisted") {
    const g = await canUseFeature(accountId, "agent_calling");
    if (!g.allowed) return { allowed: false as const, reason: g.reason || "agent_calling required" };
  }
  if (mode === "automated" || mode === "ivr") {
    const g = await canUseFeature(accountId, "automated_voice_campaigns");
    if (!g.allowed) {
      return { allowed: false as const, reason: g.reason || "automated_voice_campaigns required" };
    }
  }
  if (mode === "ivr") {
    const g = await canUseFeature(accountId, "ivr_builder");
    if (!g.allowed) return { allowed: false as const, reason: g.reason || "ivr_builder required" };
  }
  return { allowed: true as const };
}

export async function createVoiceCampaign(input: CreateVoiceCampaignInput) {
  await ensureSeeded();
  const base = await assertCanUseCallCampaigns(input.accountId);
  if (!base.allowed) throw new Error(base.reason);
  const modeGate = await assertModeEntitlement(input.accountId, input.mode);
  if (!modeGate.allowed) throw new Error(modeGate.reason);

  const providerId = input.providerId || defaultVoiceProviderId();
  const row = await sqlOne<{ id: string }>(
    `insert into voice_campaigns (
      account_id, name, description, objective, mode, timezone,
      starts_at, ends_at, calling_hours, daily_call_limit, max_concurrent,
      max_attempts, retry_interval_minutes, assignment_strategy, provider_id,
      options, created_by_user_id, status
    ) values (
      $1,$2,$3,$4,$5,$6,
      $7::timestamptz,$8::timestamptz,$9::jsonb,$10,$11,
      $12,$13,$14,$15,
      $16::jsonb,$17,'DRAFT'
    ) returning id`,
    [
      input.accountId,
      input.name.trim(),
      input.description || null,
      input.objective || null,
      input.mode,
      input.timezone || "Asia/Kolkata",
      input.startsAt || null,
      input.endsAt || null,
      JSON.stringify(input.callingHours || { start: "09:00", end: "19:00", days: [1, 2, 3, 4, 5, 6] }),
      input.dailyCallLimit ?? 500,
      input.maxConcurrent ?? 5,
      input.maxAttempts ?? 2,
      input.retryIntervalMinutes ?? 60,
      input.assignmentStrategy || "manual",
      providerId,
      JSON.stringify(input.options || {}),
      input.userId || null,
    ],
  );
  if (!row) throw new Error("failed_to_create_campaign");
  return getVoiceCampaign(input.accountId, row.id);
}

export async function getVoiceCampaign(accountId: string, campaignId: string) {
  await ensureSeeded();
  return sqlOne<Record<string, unknown>>(
    `select * from voice_campaigns where account_id = $1 and id = $2`,
    [accountId, campaignId],
  );
}

export async function listVoiceCampaigns(accountId: string, limit = 50) {
  await ensureSeeded();
  return sql<Record<string, unknown>>(
    `select id, name, mode, status, timezone, starts_at, ends_at, provider_id,
            estimated_cost_paise, actual_cost_paise, audience_summary, approved_at, created_at, updated_at
     from voice_campaigns
     where account_id = $1
     order by created_at desc
     limit $2`,
    [accountId, Math.min(200, Math.max(1, limit))],
  );
}

export async function updateVoiceCampaign(
  accountId: string,
  campaignId: string,
  patch: Record<string, unknown>,
) {
  await ensureSeeded();
  const current = await getVoiceCampaign(accountId, campaignId);
  if (!current) throw new Error("not_found");
  const status = String(current.status);
  if (!["DRAFT", "READY", "PAUSED", "SCHEDULED"].includes(status) && patch.status === undefined) {
    // Allow limited patches on running campaigns (pause handled elsewhere)
    if (Object.keys(patch).some((k) => !["description", "options"].includes(k))) {
      throw new Error("campaign_not_editable");
    }
  }

  const fields: string[] = [];
  const params: unknown[] = [accountId, campaignId];
  const map: Record<string, string> = {
    name: "name",
    description: "description",
    objective: "objective",
    mode: "mode",
    timezone: "timezone",
    starts_at: "starts_at",
    ends_at: "ends_at",
    daily_call_limit: "daily_call_limit",
    max_concurrent: "max_concurrent",
    max_attempts: "max_attempts",
    retry_interval_minutes: "retry_interval_minutes",
    assignment_strategy: "assignment_strategy",
    script_id: "script_id",
    ivr_flow_id: "ivr_flow_id",
    provider_id: "provider_id",
  };

  for (const [key, col] of Object.entries(map)) {
    if (patch[key] !== undefined) {
      params.push(patch[key]);
      fields.push(`${col} = $${params.length}`);
    }
  }
  if (patch.calling_hours !== undefined) {
    params.push(JSON.stringify(patch.calling_hours));
    fields.push(`calling_hours = $${params.length}::jsonb`);
  }
  if (patch.options !== undefined) {
    params.push(JSON.stringify(patch.options));
    fields.push(`options = $${params.length}::jsonb`);
  }
  if (!fields.length) return current;
  fields.push("updated_at = now()");
  await sql(
    `update voice_campaigns set ${fields.join(", ")} where account_id = $1 and id = $2`,
    params,
  );
  return getVoiceCampaign(accountId, campaignId);
}

export async function setVoiceCampaignStatus(
  accountId: string,
  campaignId: string,
  status: VoiceCampaignStatus,
  actorUserId?: string | null,
) {
  await ensureSeeded();
  const campaign = await getVoiceCampaign(accountId, campaignId);
  if (!campaign) throw new Error("not_found");

  if (status === "READY" || status === "SCHEDULED" || status === "QUEUED") {
    if (!campaign.approved_at) throw new Error("campaign_requires_approval");
  }
  if (status === "RUNNING" || status === "QUEUED") {
    const mode = String(campaign.mode) as VoiceCampaignMode;
    const modeGate = await assertModeEntitlement(accountId, mode);
    if (!modeGate.allowed) throw new Error(modeGate.reason);
    const provider = getVoiceProvider(String(campaign.provider_id || "mock"));
    if (mode === "automated" && !provider.getSupportedFeatures().outbound_auto) {
      throw new Error("provider_lacks_outbound_auto");
    }
    if (mode === "ivr" && !provider.getSupportedFeatures().ivr) {
      throw new Error("provider_lacks_ivr");
    }
  }

  await sql(
    `update voice_campaigns set status = $3, updated_at = now()
     where account_id = $1 and id = $2`,
    [accountId, campaignId, status],
  );
  if (actorUserId) {
    await sql(
      `update voice_campaigns set options = coalesce(options, '{}'::jsonb) || $3::jsonb
       where account_id = $1 and id = $2`,
      [accountId, campaignId, JSON.stringify({ last_status_actor: actorUserId })],
    );
  }
  return getVoiceCampaign(accountId, campaignId);
}

export async function approveVoiceCampaign(
  accountId: string,
  campaignId: string,
  userId: string,
) {
  await ensureSeeded();
  const campaign = await getVoiceCampaign(accountId, campaignId);
  if (!campaign) throw new Error("not_found");
  const recipients = await sqlOne<{ c: number }>(
    `select count(*)::int as c from voice_campaign_recipients
     where campaign_id = $1 and status = 'PENDING'`,
    [campaignId],
  );
  if ((recipients?.c || 0) < 1) throw new Error("no_eligible_recipients");

  await sql(
    `update voice_campaigns set
       approved_at = now(),
       approved_by_user_id = $3,
       status = case when starts_at is not null and starts_at > now() then 'SCHEDULED' else 'READY' end,
       updated_at = now()
     where account_id = $1 and id = $2`,
    [accountId, campaignId, userId],
  );
  return getVoiceCampaign(accountId, campaignId);
}

export type AudienceMaterializeInput = {
  accountId: string;
  campaignId: string;
  sourceType: string;
  segmentId?: string | null;
  filters?: AudienceFilter | null;
  leadIds?: string[];
  csvRows?: { name?: string; phone: string; lead_id?: string }[];
};

export async function materializeVoiceAudience(input: AudienceMaterializeInput) {
  await ensureSeeded();
  const campaign = await getVoiceCampaign(input.accountId, input.campaignId);
  if (!campaign) throw new Error("not_found");
  if (!["DRAFT", "READY"].includes(String(campaign.status))) {
    throw new Error("audience_locked");
  }

  type Row = { lead_id: string | null; name: string | null; phone: string };
  let candidates: Row[] = [];

  if (input.sourceType === "selected_leads" && input.leadIds?.length) {
    const leads = await sql<{ id: string; name: string | null; mobile: string | null; whatsapp_number: string | null }>(
      `select id, name, mobile, whatsapp_number from leads
       where account_id = $1 and id = any($2::uuid[])`,
      [input.accountId, input.leadIds],
    );
    candidates = leads.map((l) => ({
      lead_id: l.id,
      name: l.name,
      phone: l.mobile || l.whatsapp_number || "",
    }));
  } else if (input.sourceType === "csv_import" && input.csvRows?.length) {
    candidates = input.csvRows.map((r) => ({
      lead_id: r.lead_id || null,
      name: r.name || null,
      phone: r.phone,
    }));
  } else {
    const filter =
      input.filters ||
      (input.segmentId
        ? await (async () => {
            const seg = await sqlOne<{ filters: unknown }>(
              `select filters from audience_segments where account_id = $1 and id = $2`,
              [input.accountId, input.segmentId],
            );
            return parseAudienceFilter(seg?.filters) || { match: "and" as const, rules: [] };
          })()
        : { match: "and" as const, rules: [] });
    const contacts = await listAudienceContacts(input.accountId, "call", filter);
    candidates = contacts.map((c) => ({
      lead_id: c.id,
      name: c.name,
      phone: c.mobile || c.whatsapp_number || "",
    }));
  }

  await sql(`delete from voice_campaign_recipients where campaign_id = $1`, [input.campaignId]);
  await sql(`delete from voice_campaign_audiences where campaign_id = $1`, [input.campaignId]);

  const seen = new Set<string>();
  let matched = 0;
  let eligible = 0;
  let excluded = 0;
  let duplicates = 0;
  const callingHours = (campaign.calling_hours || {}) as {
    start?: string;
    end?: string;
    days?: number[];
  };

  for (const c of candidates) {
    matched += 1;
    const normalized = normalizeVoicePhone(c.phone);
    if (!normalized) {
      excluded += 1;
      continue;
    }
    if (seen.has(normalized)) {
      duplicates += 1;
      continue;
    }
    seen.add(normalized);

    const check = await assertRecipientEligible({
      accountId: input.accountId,
      phone: normalized,
      leadId: c.lead_id,
      timezone: String(campaign.timezone || "Asia/Kolkata"),
      callingHours,
      skipHoursCheck: true,
    });

    if (!check.eligible) {
      excluded += 1;
      await sql(
        `insert into voice_campaign_recipients
          (account_id, campaign_id, lead_id, name, phone, phone_normalized, status, skip_reason)
         values ($1,$2,$3,$4,$5,$6,'EXCLUDED',$7)
         on conflict (campaign_id, phone_normalized) do nothing`,
        [
          input.accountId,
          input.campaignId,
          c.lead_id,
          c.name,
          c.phone,
          normalized,
          check.reason,
        ],
      );
      continue;
    }

    eligible += 1;
    await sql(
      `insert into voice_campaign_recipients
        (account_id, campaign_id, lead_id, name, phone, phone_normalized, status, consent_verified_at)
       values ($1,$2,$3,$4,$5,$6,'PENDING',now())
       on conflict (campaign_id, phone_normalized) do update set
         status = 'PENDING', skip_reason = null, consent_verified_at = now(), updated_at = now()`,
      [input.accountId, input.campaignId, c.lead_id, c.name, c.phone, normalized],
    );
  }

  const price = await getActivePrice("call").catch(() => null);
  const unitPaise = price
    ? price.providerPaise + price.markupPaise + Math.round(((price.providerPaise + price.markupPaise) * price.taxBps) / 10000)
    : 0;
  const estimate = { totalPaise: unitPaise * eligible, unitPaise };

  const summary = {
    matched,
    eligible,
    excluded,
    duplicates,
    estimated_cost_paise: estimate.totalPaise,
  };

  await sql(
    `insert into voice_campaign_audiences
      (account_id, campaign_id, source_type, segment_id, filters,
       total_matched, total_eligible, total_excluded, total_duplicates)
     values ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9)`,
    [
      input.accountId,
      input.campaignId,
      input.sourceType,
      input.segmentId || null,
      JSON.stringify(input.filters || {}),
      matched,
      eligible,
      excluded,
      duplicates,
    ],
  );

  await sql(
    `update voice_campaigns set
       audience_summary = $3::jsonb,
       estimated_cost_paise = $4,
       updated_at = now()
     where account_id = $1 and id = $2`,
    [input.accountId, input.campaignId, JSON.stringify(summary), estimate.totalPaise],
  );

  return summary;
}

export async function assignAgents(
  accountId: string,
  campaignId: string,
  userIds: string[],
  strategy = "manual",
) {
  await ensureSeeded();
  await sql(`delete from voice_agent_assignments where campaign_id = $1`, [campaignId]);
  for (const userId of userIds) {
    await sql(
      `insert into voice_agent_assignments (account_id, campaign_id, user_id, active)
       values ($1,$2,$3,true)
       on conflict (campaign_id, user_id) do update set active = true`,
      [accountId, campaignId, userId],
    );
  }
  await sql(
    `update voice_campaigns set assignment_strategy = $3, updated_at = now()
     where account_id = $1 and id = $2`,
    [accountId, campaignId, strategy],
  );
}

export async function upsertVoiceScript(
  accountId: string,
  input: {
    id?: string;
    name: string;
    language?: string;
    voiceKey?: string;
    introduction?: string;
    mainMessage: string;
    closingMessage?: string;
    ttsEnabled?: boolean;
    variables?: string[];
    status?: string;
  },
) {
  await ensureSeeded();
  if (input.id) {
    await sql(
      `update voice_scripts set
         name = $3, language = $4, voice_key = $5, introduction = $6,
         main_message = $7, closing_message = $8, tts_enabled = $9,
         variables = $10::jsonb, status = coalesce($11, status), updated_at = now()
       where account_id = $1 and id = $2`,
      [
        accountId,
        input.id,
        input.name,
        input.language || "en-IN",
        input.voiceKey || null,
        input.introduction || null,
        input.mainMessage,
        input.closingMessage || null,
        input.ttsEnabled ?? false,
        JSON.stringify(input.variables || []),
        input.status || null,
      ],
    );
    return sqlOne(`select * from voice_scripts where account_id = $1 and id = $2`, [
      accountId,
      input.id,
    ]);
  }
  return sqlOne(
    `insert into voice_scripts
      (account_id, name, language, voice_key, introduction, main_message, closing_message, tts_enabled, variables, status)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,coalesce($10,'draft'))
     returning *`,
    [
      accountId,
      input.name,
      input.language || "en-IN",
      input.voiceKey || null,
      input.introduction || null,
      input.mainMessage,
      input.closingMessage || null,
      input.ttsEnabled ?? false,
      JSON.stringify(input.variables || []),
      input.status || "draft",
    ],
  );
}

export async function listVoiceScripts(accountId: string) {
  await ensureSeeded();
  return sql(
    `select * from voice_scripts where account_id = $1 order by updated_at desc limit 100`,
    [accountId],
  );
}

export async function getCampaignDashboard(accountId: string) {
  await ensureSeeded();
  const campaigns = await sqlOne<{
    total: number;
    running: number;
    draft: number;
    completed: number;
  }>(
    `select
       count(*)::int as total,
       count(*) filter (where status = 'RUNNING')::int as running,
       count(*) filter (where status = 'DRAFT')::int as draft,
       count(*) filter (where status = 'COMPLETED')::int as completed
     from voice_campaigns where account_id = $1`,
    [accountId],
  );
  const calls = await sqlOne<{
    initiated: number;
    answered: number;
    completed: number;
    failed: number;
  }>(
    `select
       count(*) filter (where status in ('INITIATED','RINGING','ANSWERED','COMPLETED','BUSY','NO_ANSWER','FAILED'))::int as initiated,
       count(*) filter (where status in ('ANSWERED','COMPLETED'))::int as answered,
       count(*) filter (where status = 'COMPLETED')::int as completed,
       count(*) filter (where status = 'FAILED')::int as failed
     from voice_calls where account_id = $1 and created_at >= now() - interval '30 days'`,
    [accountId],
  );
  return { campaigns: campaigns || { total: 0, running: 0, draft: 0, completed: 0 }, calls: calls || { initiated: 0, answered: 0, completed: 0, failed: 0 } };
}
