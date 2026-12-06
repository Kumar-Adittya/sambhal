import { renderCampaignMessage } from "@/lib/campaigns";
import { hasPromotionalChannelConsent } from "@/lib/communications/consent";
import { channelEnabled } from "@/lib/communications/env";
import { stagingMaxBatch, stagingRecipientBlocked } from "@/lib/communications/staging-controls";
import { isAddressSuppressed } from "@/lib/communications/suppression";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getActivePrice, priceCategory } from "@/lib/communications/pricing";
import { sendEmailMessage, sendSmsMessage } from "@/lib/communications/providers";
import { isWithinQuietHours, quoteUsage, smsSegments } from "@/lib/communications/sms";
import { releaseWallet, reserveWallet } from "@/lib/communications/wallet";

type AudienceRow = {
  id: string;
  lead_id: string | null;
  name: string | null;
  phone: string | null;
  email: string | null;
};

type CampaignRow = {
  id: string;
  channel: string;
  status: string;
  message_body: string | null;
  message_subject: string | null;
  options: Record<string, unknown> | null;
  scheduled_at: string | null;
};

export async function estimateMessageCost(input: {
  channel: string;
  body: string;
  recipients: number;
}) {
  const recipients = Math.max(0, Math.floor(input.recipients));
  const price = await getActivePrice(input.channel, priceCategory(input.channel));
  if (!price) return { error: "pricing_not_configured" as const };
  const sms = input.channel === "sms" ? smsSegments(input.body) : null;
  const unitsEach = input.channel === "sms" ? sms?.segments || 0 : 1;
  const quote = quoteUsage({
    providerPaisePerUnit: price.providerPaise,
    markupPaisePerUnit: price.markupPaise,
    taxBps: price.taxBps,
    units: unitsEach * recipients,
  });
  return {
    error: null,
    encoding: sms?.encoding ?? null,
    segmentsPerMessage: unitsEach,
    recipients,
    providerPaise: quote.providerPaise,
    markupPaise: quote.markupPaise,
    taxPaise: quote.taxPaise,
    totalPaise: quote.totalPaise,
    unitLabel: price.unitLabel,
  };
}

async function hasChannelConsent(accountId: string, channel: string, row: AudienceRow) {
  if (channel !== "sms" && channel !== "email" && channel !== "whatsapp") return false;
  return hasPromotionalChannelConsent({
    accountId,
    channel,
    leadId: row.lead_id,
    phone: row.phone,
    email: row.email,
  });
}

async function refreshCampaignCounts(accountId: string, campaignId: string) {
  const stats = await sqlOne<{
    queued: number;
    accepted: number;
    failed: number;
    spent: number;
  }>(
    `select
       (select count(*)::int from campaign_audience
         where account_id = $1 and campaign_id = $2 and status = 'queued') as queued,
       (select count(*)::int from campaign_audience
         where account_id = $1 and campaign_id = $2
           and status in ('sent', 'demo_simulated')) as accepted,
       (select count(*)::int from campaign_audience
         where account_id = $1 and campaign_id = $2 and status = 'failed') as failed,
       (select coalesce(-sum(amount_paise), 0) from wallet_transactions
         where account_id = $1 and campaign_id = $2
           and type in ('reserve', 'release')) as spent`,
    [accountId, campaignId],
  );
  const queued = stats?.queued ?? 0;
  const accepted = stats?.accepted ?? 0;
  const failed = stats?.failed ?? 0;
  await sql(
    `update marketing_campaigns set
       sent_count = $3,
       failed_count = $4,
       actual_cost_paise = $5,
       status = case
         when status in ('cancelled', 'paused', 'draft') then status
         when $6 = 0 then 'sent'
         else status
       end,
       completed_at = case when $6 = 0 then coalesce(completed_at, now()) else completed_at end
     where account_id = $1 and id = $2`,
    [accountId, campaignId, accepted, failed, stats?.spent ?? 0, queued],
  );
}

async function dispatchOne(input: {
  accountId: string;
  campaign: CampaignRow;
  row: AudienceRow;
  businessName: string;
}) {
  const channel = input.campaign.channel;
  const address = channel === "email" ? input.row.email : input.row.phone;
  if (!address) {
    await sql(
      `update campaign_audience set status = 'failed', skip_reason = 'missing_address'
       where id = $1 and account_id = $2 and status = 'queued'`,
      [input.row.id, input.accountId],
    );
    return { outcome: "failed" as const };
  }
  const stagingBlock = stagingRecipientBlocked({
    channel,
    phone: input.row.phone,
    email: input.row.email,
  });
  if (stagingBlock) {
    await sql(
      `update campaign_audience set status = 'skipped', skip_reason = $3
       where id = $1 and account_id = $2 and status = 'queued'`,
      [input.row.id, input.accountId, stagingBlock.slice(0, 120)],
    );
    return { outcome: "skipped" as const };
  }
  if (!(await hasChannelConsent(input.accountId, channel, input.row))) {
    await sql(
      `update campaign_audience set status = 'skipped', skip_reason = 'no_channel_consent'
       where id = $1 and account_id = $2 and status = 'queued'`,
      [input.row.id, input.accountId],
    );
    return { outcome: "skipped" as const };
  }
  if (await isAddressSuppressed(input.accountId, channel, address)) {
    await sql(
      `update campaign_audience set status = 'skipped', skip_reason = 'suppressed'
       where id = $1 and account_id = $2 and status = 'queued'`,
      [input.row.id, input.accountId],
    );
    return { outcome: "skipped" as const };
  }

  const body = renderCampaignMessage(input.campaign.message_body || "", {
    name: input.row.name,
    business: input.businessName,
  });
  if (!body.trim()) {
    await sql(
      `update campaign_audience set status = 'failed', skip_reason = 'empty_body'
       where id = $1 and account_id = $2 and status = 'queued'`,
      [input.row.id, input.accountId],
    );
    return { outcome: "failed" as const };
  }

  const price = await getActivePrice(channel, priceCategory(channel));
  if (!price) {
    await sql(
      `update campaign_audience set status = 'failed', skip_reason = 'pricing_not_configured'
       where id = $1 and account_id = $2 and status = 'queued'`,
      [input.row.id, input.accountId],
    );
    return { outcome: "failed" as const };
  }
  const units = channel === "sms" ? smsSegments(body).segments : 1;
  if (units < 1) return { outcome: "failed" as const };
  const quote = quoteUsage({
    providerPaisePerUnit: price.providerPaise,
    markupPaisePerUnit: price.markupPaise,
    taxBps: price.taxBps,
    units,
  });

  const idempotencyKey = `${input.campaign.id}:${input.row.id}`;
  let message: { id: string; status: string; simulated?: boolean } | null = await sqlOne<{
    id: string;
    status: string;
  }>(
    `insert into campaign_messages (
       account_id, campaign_id, audience_id, channel, idempotency_key, provider, status,
       delivery_state, billing_state, cost_paise, units
     ) values ($1,$2,$3,$4,$5,$6,'reserved','queued','reserved',$7,$8)
     on conflict (account_id, idempotency_key) do nothing
     returning id, status`,
    [
      input.accountId,
      input.campaign.id,
      input.row.id,
      channel,
      idempotencyKey,
      channel === "email" ? "ses" : "msg91",
      quote.totalPaise,
      units,
    ],
  );
  if (!message) {
    message = await sqlOne<{ id: string; status: string; simulated?: boolean }>(
      `select id, status, simulated from campaign_messages
       where account_id = $1 and idempotency_key = $2`,
      [input.accountId, idempotencyKey],
    );
    if (!message) return { outcome: "failed" as const };
    if (message.status === "calling") {
      await sql(
        `update campaign_messages set status = 'reconcile', error_detail = 'interrupted_send', updated_at = now()
         where id = $1`,
        [message.id],
      );
      await sql(
        `update campaign_audience set status = 'failed', skip_reason = 'reconcile'
         where id = $1 and account_id = $2 and status = 'queued'`,
        [input.row.id, input.accountId],
      );
      return { outcome: "failed" as const };
    }
    if (message.status !== "reserved") {
      if (message.status === "accepted") {
        await sql(
          `update campaign_audience set status = $3, sent_at = coalesce(sent_at, now()),
             skip_reason = case when $4 then coalesce(skip_reason, 'provider_accepted_not_delivered') else skip_reason end
           where id = $1 and account_id = $2 and status = 'queued'`,
          [
            input.row.id,
            input.accountId,
            message.simulated ? "demo_simulated" : "sent",
            Boolean(message.simulated),
          ],
        );
      }
      return { outcome: "already" as const };
    }
  }

  const reserved = await reserveWallet({
    accountId: input.accountId,
    amountPaise: quote.totalPaise,
    idempotencyKey: `reserve:${idempotencyKey}`,
    campaignId: input.campaign.id,
    reason: `${channel} message`,
  });
  if (!reserved.ok) return { outcome: "blocked" as const };

  await sql(`update campaign_messages set status = 'calling', updated_at = now() where id = $1`, [
    message.id,
  ]);
  const result =
    channel === "email"
      ? await sendEmailMessage({
          to: address,
          body,
          subject: input.campaign.message_subject || input.businessName,
          idempotencyKey,
        })
      : await sendSmsMessage({ to: address, body, idempotencyKey });

  if (result.status === "reconcile") {
    // Keep reservation until reconciled — do not settle or release yet.
    await sql(
      `update campaign_messages
       set status = 'reconcile',
           delivery_state = 'unknown',
           billing_state = 'pending_reconciliation',
           error_detail = $2,
           simulated = false,
           updated_at = now()
       where id = $1`,
      [message.id, result.error || "reconcile"],
    );
    await sql(
      `update campaign_audience set status = 'failed', skip_reason = 'reconcile'
       where id = $1 and account_id = $2`,
      [input.row.id, input.accountId],
    );
    return { outcome: "failed" as const };
  }

  if (!result.ok) {
    await releaseWallet({
      accountId: input.accountId,
      amountPaise: quote.totalPaise,
      idempotencyKey: `release:${idempotencyKey}`,
      campaignId: input.campaign.id,
      reason: result.error || "provider_rejected",
    });
    await sql(
      `update campaign_messages
       set status = 'failed',
           delivery_state = 'failed',
           billing_state = 'released',
           error_detail = $2,
           simulated = $3,
           updated_at = now()
       where id = $1`,
      [message.id, result.error || "provider_rejected", result.simulated],
    );
    await sql(
      `update campaign_audience set status = 'failed', skip_reason = $3
       where id = $1 and account_id = $2`,
      [input.row.id, input.accountId, (result.error || "provider_rejected").slice(0, 120)],
    );
    return { outcome: "failed" as const };
  }

  // Simulated / mock acceptance is never billable.
  if (result.simulated) {
    await releaseWallet({
      accountId: input.accountId,
      amountPaise: quote.totalPaise,
      idempotencyKey: `release:${idempotencyKey}`,
      campaignId: input.campaign.id,
      reason: "simulated_not_billable",
    });
    await sql(
      `update campaign_messages set
         status = 'accepted',
         delivery_state = 'simulated',
         billing_state = 'not_billable',
         provider = $2,
         provider_message_id = $3,
         simulated = true,
         updated_at = now()
       where id = $1`,
      [message.id, result.provider, result.providerMessageId || null],
    );
    await sql(
      `update campaign_audience set
         status = 'demo_simulated',
         sent_at = now(),
         skip_reason = 'provider_accepted_not_delivered',
         meta = $3::jsonb
       where id = $1 and account_id = $2`,
      [
        input.row.id,
        input.accountId,
        JSON.stringify({
          simulated: true,
          delivery: "simulated",
          billing: "not_billable",
          provider_message_id: result.providerMessageId || null,
        }),
      ],
    );
    return { outcome: "accepted" as const };
  }

  await sql(
    `insert into communication_usage (
       account_id, campaign_id, message_id, channel, units,
       provider_paise, markup_paise, tax_paise, total_paise, pricing_id
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
    [
      input.accountId,
      input.campaign.id,
      message.id,
      channel,
      units,
      quote.providerPaise,
      quote.markupPaise,
      quote.taxPaise,
      quote.totalPaise,
      price.id,
    ],
  );
  await sql(
    `update campaign_messages set
       status = 'accepted',
       delivery_state = 'accepted',
       billing_state = 'settled',
       provider = $2,
       provider_message_id = $3,
       simulated = false,
       updated_at = now()
     where id = $1`,
    [message.id, result.provider, result.providerMessageId || null],
  );
  await sql(
    `update campaign_audience set
       status = 'sent',
       sent_at = now(),
       skip_reason = null,
       meta = $3::jsonb
     where id = $1 and account_id = $2`,
    [
      input.row.id,
      input.accountId,
      JSON.stringify({
        simulated: false,
        delivery: "accepted",
        billing: "settled",
        provider_message_id: result.providerMessageId || null,
      }),
    ],
  );
  return { outcome: "accepted" as const };
}

export async function dispatchQueuedCampaign(accountId: string, campaignId: string, limit = 20) {
  await ensureSeeded();
  // Communications campaigns require an active subscription and campaign quota.
  const { getTenantEntitlements, canUseFeature } = await import(
    "@/lib/billing/tenant-entitlements"
  );
  const ent = await getTenantEntitlements(accountId);
  if (!ent.mutation_allowed) {
    return {
      deferred: true as const,
      reason: "subscription_inactive" as const,
      lifecycle: ent.lifecycle,
    };
  }
  const campaignFeature = await canUseFeature(accountId, "whatsapp_campaigns");
  const maxCampaigns = Number(ent.features.max_campaigns_per_month ?? 0);
  if (maxCampaigns <= 0 && !campaignFeature.allowed) {
    return { deferred: true as const, reason: "entitlement_blocked" as const };
  }

  const campaign = await sqlOne<CampaignRow>(
    `select id, channel, status, message_body, message_subject, options, scheduled_at
     from marketing_campaigns
     where id = $1 and account_id = $2`,
    [campaignId, accountId],
  );
  if (!campaign) return { error: "not_found" as const };
  if (campaign.channel !== "sms" && campaign.channel !== "email") {
    return { error: "unsupported_channel" as const };
  }
  if (!channelEnabled(campaign.channel)) {
    return { deferred: true as const, reason: "channel_disabled" as const };
  }
  if (["paused", "cancelled", "draft"].includes(campaign.status)) {
    return { deferred: true as const, reason: campaign.status };
  }
  if (campaign.scheduled_at && Date.parse(campaign.scheduled_at) > Date.now()) {
    return { deferred: true as const, reason: "scheduled" };
  }
  const options = campaign.options || {};
  const quiet = options.quiet_hours as { start?: string; end?: string; timeZone?: string } | undefined;
  if (quiet?.start && quiet?.end) {
    const inside = isWithinQuietHours(new Date(), {
      start: quiet.start,
      end: quiet.end,
      timeZone: quiet.timeZone || "Asia/Kolkata",
    });
    if (inside) return { deferred: true as const, reason: "quiet_hours" };
  }
  if (typeof options.expires_at === "string" && Date.parse(options.expires_at) <= Date.now()) {
    await sql(
      `update campaign_audience set status = 'skipped', skip_reason = 'expired'
       where account_id = $1 and campaign_id = $2 and status = 'queued'`,
      [accountId, campaignId],
    );
    await refreshCampaignCounts(accountId, campaignId);
    return { expired: true as const };
  }

  const profile = await sqlOne<{ business_name: string }>(
    `select business_name from dealer_profiles where account_id = $1`,
    [accountId],
  );
  const batchLimit = stagingMaxBatch(Math.min(50, Math.max(1, limit)));
  const rows = await sql<AudienceRow>(
    `select id, lead_id, name, phone, email
     from campaign_audience
     where account_id = $1 and campaign_id = $2 and status = 'queued'
     order by created_at
     limit $3`,
    [accountId, campaignId, batchLimit],
  );

  let accepted = 0;
  let failed = 0;
  let skipped = 0;
  let blocked = false;
  for (const row of rows) {
    const result = await dispatchOne({
      accountId,
      campaign,
      row,
      businessName: profile?.business_name || "Sambhal",
    });
    if (result.outcome === "accepted") accepted += 1;
    else if (result.outcome === "failed") failed += 1;
    else if (result.outcome === "skipped") skipped += 1;
    else if (result.outcome === "blocked") {
      blocked = true;
      break;
    }
  }
  await refreshCampaignCounts(accountId, campaignId);
  return { accepted, failed, skipped, blocked, processed: rows.length };
}

export async function dispatchDueCampaigns(accountId?: string) {
  await ensureSeeded();
  const params: unknown[] = [];
  let accountClause = "";
  if (accountId) {
    params.push(accountId);
    accountClause = ` and account_id = $1`;
  }
  const campaigns = await sql<{ id: string; account_id: string }>(
    `select id, account_id from marketing_campaigns
     where channel in ('sms', 'email')
       and status in ('scheduled', 'sending')
       and (scheduled_at is null or scheduled_at <= now())
       ${accountClause}
     order by scheduled_at nulls first
     limit 20`,
    params,
  );
  const results = [];
  for (const campaign of campaigns) {
    results.push({
      campaignId: campaign.id,
      ...(await dispatchQueuedCampaign(campaign.account_id, campaign.id)),
    });
  }
  return results;
}
