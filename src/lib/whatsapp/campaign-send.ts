import { hasPromotionalChannelConsent } from "@/lib/communications/consent";
import { channelEnabled } from "@/lib/communications/env";
import { stagingMaxBatch, stagingRecipientBlocked } from "@/lib/communications/staging-controls";
import { getWhatsAppTemplatePrice } from "@/lib/communications/pricing";
import { isWithinQuietHours, quoteUsage } from "@/lib/communications/sms";
import {
  releaseWallet,
  reserveWalletWithPricing,
} from "@/lib/communications/wallet";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { isWaOptedOut, sendWhatsAppTemplate } from "@/lib/whatsapp/cloud-api";
import {
  planWhatsAppTemplateSend,
  resolveCampaignWaTemplate,
} from "@/lib/whatsapp/templates";

const DEFAULT_RATE_PER_MINUTE = 20;

/**
 * Process queued WhatsApp campaign audience rows with explicit channel consent,
 * wallet reservation, opt-out, quiet hours, rate limiting, and honest delivery statuses.
 *
 * Phase 7: dispatches approved Meta templates only via sendWhatsAppTemplate.
 * Never falls back to free-form text after template validation or dispatch failure.
 * Simulated Meta demos are not deliveries.
 */
export async function processWhatsAppCampaignQueue(input: {
  accountId: string;
  campaignId?: string;
  limit?: number;
  ratePerMinute?: number;
}) {
  await ensureSeeded();
  if (!channelEnabled("whatsapp")) {
    if (input.campaignId) {
      await sql(
        `update campaign_audience set status='failed', skip_reason='channel_disabled'
         where account_id=$1 and campaign_id=$2 and status='queued'`,
        [input.accountId, input.campaignId],
      );
      const stats = await sqlOne<{ failed: number }>(
        `select count(*) filter (where status='failed')::int as failed
         from campaign_audience where account_id=$1 and campaign_id=$2`,
        [input.accountId, input.campaignId],
      );
      await sql(
        `update marketing_campaigns set
           status='sent',
           failed_count=$3,
           completed_at=now()
         where account_id=$1 and id=$2 and status in ('scheduled','sending','paused')`,
        [input.accountId, input.campaignId, stats?.failed || 0],
      );
    }
    return {
      processed: 0,
      sent: 0,
      failed: 0,
      skipped: 0,
      demo: 0,
      blocked: 0,
      channel_disabled: true as const,
    };
  }
  // Local/demo dealers: ensure internal WA campaign templates resolve without Meta sync.
  const { ensureDemoWaTemplatesForAccount } = await import("@/lib/whatsapp/demo-templates");
  await ensureDemoWaTemplatesForAccount(input.accountId);
  const limit = stagingMaxBatch(Math.min(50, Math.max(1, input.limit ?? 10)));
  const rate = input.ratePerMinute ?? DEFAULT_RATE_PER_MINUTE;

  const recent = await sqlOne<{ c: number }>(
    `select count(*)::int as c from campaign_audience
     where account_id=$1 and status in ('sent','demo_simulated')
       and sent_at > now() - interval '1 minute'`,
    [input.accountId],
  );
  if ((recent?.c || 0) >= rate) {
    return {
      processed: 0,
      sent: 0,
      failed: 0,
      skipped: 0,
      demo: 0,
      blocked: 0,
      rate_limited: true as const,
    };
  }

  const remaining = Math.min(limit, rate - (recent?.c || 0));

  const rows = input.campaignId
    ? await sql<{
        id: string;
        campaign_id: string;
        lead_id: string | null;
        name: string | null;
        phone: string | null;
        status: string;
      }>(
        `select id, campaign_id, lead_id, name, phone, status
         from campaign_audience
         where account_id=$1 and campaign_id=$2 and status='queued'
         order by created_at
         limit $3`,
        [input.accountId, input.campaignId, remaining],
      )
    : await sql<{
        id: string;
        campaign_id: string;
        lead_id: string | null;
        name: string | null;
        phone: string | null;
        status: string;
      }>(
        `select ca.id, ca.campaign_id, ca.lead_id, ca.name, ca.phone, ca.status
         from campaign_audience ca
         join marketing_campaigns mc on mc.id=ca.campaign_id
         where ca.account_id=$1 and mc.channel='whatsapp'
           and ca.status='queued'
           and mc.status in ('scheduled','sending')
           and (mc.scheduled_at is null or mc.scheduled_at <= now())
         order by ca.created_at
         limit $2`,
        [input.accountId, remaining],
      );

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  let demo = 0;
  let blocked = 0;

  // Cache template resolution per campaign within this batch.
  const templateCache = new Map<
    string,
    Awaited<ReturnType<typeof resolveCampaignWaTemplate>>
  >();

  for (const row of rows) {
    const campaign = await sqlOne<{
      id: string;
      message_body: string | null;
      skip_no_consent: boolean;
      account_id: string;
      status: string;
      options: Record<string, unknown> | null;
    }>(`select * from marketing_campaigns where id=$1 and account_id=$2`, [
      row.campaign_id,
      input.accountId,
    ]);
    if (!campaign || !row.phone) {
      await sql(
        `update campaign_audience set status='failed', skip_reason='missing_phone_or_body'
         where id=$1 and account_id=$2`,
        [row.id, input.accountId],
      );
      failed += 1;
      continue;
    }

    const quiet = campaign.options?.quiet_hours as
      | { start?: string; end?: string; timeZone?: string }
      | undefined;
    if (quiet?.start && quiet?.end) {
      const inside = isWithinQuietHours(new Date(), {
        start: quiet.start,
        end: quiet.end,
        timeZone: quiet.timeZone || "Asia/Kolkata",
      });
      if (inside) {
        blocked += 1;
        break;
      }
    }

    const stagingBlock = stagingRecipientBlocked({
      channel: "whatsapp",
      phone: row.phone,
      email: null,
    });
    if (stagingBlock) {
      await sql(
        `update campaign_audience set status='skipped', skip_reason=$3
         where id=$1 and account_id=$2`,
        [row.id, input.accountId, stagingBlock.slice(0, 120)],
      );
      skipped += 1;
      continue;
    }
    if (campaign.status === "paused" || campaign.status === "cancelled") {
      blocked += 1;
      break;
    }

    if (campaign.skip_no_consent) {
      const ok = await hasPromotionalChannelConsent({
        accountId: input.accountId,
        channel: "whatsapp",
        leadId: row.lead_id,
        phone: row.phone,
      });
      if (!ok) {
        await sql(
          `update campaign_audience set status='skipped', skip_reason='no_channel_consent'
           where id=$1 and account_id=$2`,
          [row.id, input.accountId],
        );
        skipped += 1;
        continue;
      }
    }

    const waId = row.phone.replace(/\D/g, "");
    if (await isWaOptedOut(input.accountId, waId)) {
      await sql(
        `update campaign_audience set status='skipped', skip_reason='opted_out'
         where id=$1 and account_id=$2`,
        [row.id, input.accountId],
      );
      skipped += 1;
      continue;
    }

    const dup = await sqlOne(
      `select id from campaign_audience
       where account_id=$1 and campaign_id=$2 and phone=$3
         and status in ('sent','demo_simulated') and id<>$4
       limit 1`,
      [input.accountId, row.campaign_id, row.phone, row.id],
    );
    if (dup) {
      await sql(
        `update campaign_audience set status='skipped', skip_reason='duplicate'
         where id=$1 and account_id=$2`,
        [row.id, input.accountId],
      );
      skipped += 1;
      continue;
    }

    let resolved = templateCache.get(row.campaign_id);
    if (!resolved) {
      resolved = await resolveCampaignWaTemplate({
        accountId: input.accountId,
        campaignId: row.campaign_id,
      });
      templateCache.set(row.campaign_id, resolved);
    }
    if (!resolved.ok) {
      await sql(
        `update campaign_audience set status='failed', skip_reason=$3
         where id=$1 and account_id=$2`,
        [row.id, input.accountId, resolved.error.slice(0, 120)],
      );
      failed += 1;
      continue;
    }

    const plan = planWhatsAppTemplateSend({
      components: resolved.components,
      bodyParams: [row.name || "there"],
      customerName: row.name,
      templateName: resolved.name,
    });
    if (!plan.ok) {
      // Never fall back to free-form text.
      await sql(
        `update campaign_audience set status='failed', skip_reason=$3
         where id=$1 and account_id=$2`,
        [row.id, input.accountId, (plan.code || plan.error || "template_plan_failed").slice(0, 120)],
      );
      failed += 1;
      continue;
    }

    // Phase 10: price by Meta template category (utility/marketing/authentication),
    // with tenant override + legacy `template` fallback. Never hardcodes live Meta rates.
    const price = await getWhatsAppTemplatePrice({
      accountId: input.accountId,
      metaCategory: resolved.category,
    });
    if (!price) {
      await sql(
        `update campaign_audience set status='failed', skip_reason='pricing_not_configured'
         where id=$1 and account_id=$2`,
        [row.id, input.accountId],
      );
      failed += 1;
      continue;
    }

    const quote = quoteUsage({
      providerPaisePerUnit: price.providerPaise,
      markupPaisePerUnit: price.markupPaise,
      taxBps: price.taxBps,
      units: 1,
    });
    const idempotencyKey = `${row.campaign_id}:${row.id}`;
    let message = await sqlOne<{ id: string; status: string }>(
      `insert into campaign_messages (
         account_id, campaign_id, audience_id, channel, idempotency_key, provider, status,
         delivery_state, billing_state, cost_paise, units
       ) values ($1,$2,$3,'whatsapp',$4,'meta_whatsapp','reserved','queued','reserved',$5,1)
       on conflict (account_id, idempotency_key) do nothing
       returning id, status`,
      [input.accountId, row.campaign_id, row.id, idempotencyKey, quote.totalPaise],
    );
    if (!message) {
      message = await sqlOne<{ id: string; status: string }>(
        `select id, status from campaign_messages
         where account_id = $1 and idempotency_key = $2`,
        [input.accountId, idempotencyKey],
      );
      if (!message || message.status !== "reserved") {
        if (message?.status === "accepted") {
          await sql(
            `update campaign_audience set status = 'sent', sent_at = coalesce(sent_at, now())
             where id = $1 and account_id = $2 and status = 'queued'`,
            [row.id, input.accountId],
          );
        }
        continue;
      }
    }

    const reserved = await reserveWalletWithPricing({
      accountId: input.accountId,
      amountPaise: quote.totalPaise,
      idempotencyKey: `reserve:${idempotencyKey}`,
      campaignId: row.campaign_id,
      reason: `whatsapp ${price.category} template`,
      pricingId: price.id,
    });
    if (!reserved.ok) {
      blocked += 1;
      break;
    }

    // Atomic claim: only one runner (dispatch loop or "Run now") may move this message
    // from reserved to calling. A runner that loses the claim must not send.
    const claimed = await sqlOne<{ id: string }>(
      `update campaign_messages set status = 'calling', updated_at = now()
       where id = $1 and status = 'reserved'
       returning id`,
      [message.id],
    );
    if (!claimed) {
      skipped += 1;
      continue;
    }

    const result = await sendWhatsAppTemplate({
      accountId: input.accountId,
      toWaId: waId,
      templateName: resolved.name,
      languageCode: resolved.language,
      components: plan.components,
      bodyPreview: resolved.bodyPreview || campaign.message_body,
      connectionId: resolved.connectionId,
      phoneNumberId: resolved.phoneNumberId,
    });

    if (!result.ok) {
      await releaseWallet({
        accountId: input.accountId,
        amountPaise: quote.totalPaise,
        idempotencyKey: `release:${idempotencyKey}`,
        campaignId: row.campaign_id,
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
        [message.id, (result.error || "provider_rejected").slice(0, 200), result.simulated],
      );
      await sql(
        `update campaign_audience set status='failed', skip_reason=$3
         where id=$1 and account_id=$2`,
        [row.id, input.accountId, (result.error || "provider_rejected").slice(0, 120)],
      );
      failed += 1;
      continue;
    }

    const providerMessageId =
      result.provider_message_id ||
      (result.simulated ? `mock_meta_whatsapp_${idempotencyKey}` : null);

    if (result.simulated) {
      await releaseWallet({
        accountId: input.accountId,
        amountPaise: quote.totalPaise,
        idempotencyKey: `release:${idempotencyKey}`,
        campaignId: row.campaign_id,
        reason: "simulated_not_billable",
      });
      await sql(
        `update campaign_messages set
           status = 'accepted',
           delivery_state = 'simulated',
           billing_state = 'not_billable',
           provider_message_id = $2,
           simulated = true,
           updated_at = now()
         where id = $1`,
        [message.id, providerMessageId],
      );
      await sql(
        `update campaign_audience set
           status='demo_simulated', sent_at=now(),
           skip_reason='demo_not_delivered_to_meta',
           meta = $3::jsonb
         where id=$1 and account_id=$2`,
        [
          row.id,
          input.accountId,
          JSON.stringify({
            simulated: true,
            delivery: "simulated",
            billing: "not_billable",
            provider_message_id: providerMessageId,
            template_name: resolved.name,
            template_language: resolved.language,
          }),
        ],
      );
      demo += 1;
    } else {
      await sql(
        `insert into communication_usage (
           account_id, campaign_id, message_id, channel, units,
           provider_paise, markup_paise, tax_paise, total_paise, pricing_id,
           pricing_category, destination
         ) values ($1,$2,$3,'whatsapp',1,$4,$5,$6,$7,$8,$9,$10)`,
        [
          input.accountId,
          row.campaign_id,
          message.id,
          quote.providerPaise,
          quote.markupPaise,
          quote.taxPaise,
          quote.totalPaise,
          price.id,
          price.category,
          price.destination,
        ],
      );
      await sql(
        `update campaign_messages set
           status = 'accepted',
           delivery_state = 'accepted',
           billing_state = 'settled',
           provider_message_id = $2,
           simulated = false,
           updated_at = now()
         where id = $1`,
        [message.id, providerMessageId],
      );
      await sql(
        `update campaign_audience set
           status='sent', sent_at=now(), skip_reason=null,
           meta = $3::jsonb
         where id=$1 and account_id=$2`,
        [
          row.id,
          input.accountId,
          JSON.stringify({
            simulated: false,
            delivery: "accepted",
            billing: "settled",
            provider_message_id: providerMessageId,
            template_name: resolved.name,
            template_language: resolved.language,
          }),
        ],
      );
      sent += 1;
    }

    await sql(
      `update marketing_campaigns set status='sending', started_at=coalesce(started_at, now())
       where id=$1 and account_id=$2`,
      [row.campaign_id, input.accountId],
    );
  }

  if (input.campaignId) {
    const left = await sqlOne<{ c: number }>(
      `select count(*)::int as c from campaign_audience
       where account_id=$1 and campaign_id=$2 and status='queued'`,
      [input.accountId, input.campaignId],
    );
    // Only complete when this pass actually drained the queue (avoid marking
    // "sent" when Run now found zero queued rows and never attempted delivery).
    if ((left?.c || 0) === 0 && rows.length > 0) {
      const stats = await sqlOne<{ sent: number; failed: number; spent: number }>(
        `select
           count(*) filter (where status in ('sent','demo_simulated'))::int as sent,
           count(*) filter (where status='failed')::int as failed,
           (select coalesce(-sum(amount_paise), 0) from wallet_transactions
             where account_id = $1 and campaign_id = $2
               and type in ('reserve', 'release')) as spent
         from campaign_audience where account_id=$1 and campaign_id=$2`,
        [input.accountId, input.campaignId],
      );
      await sql(
        `update marketing_campaigns set
           status='sent',
           sent_count=$3,
           failed_count=$4,
           actual_cost_paise=$5,
           completed_at=now()
         where account_id=$1 and id=$2`,
        [
          input.accountId,
          input.campaignId,
          stats?.sent || 0,
          stats?.failed || 0,
          stats?.spent || 0,
        ],
      );
    }
  }

  return {
    processed: rows.length,
    sent,
    failed,
    skipped,
    demo,
    blocked,
    rate_limited: false as const,
  };
}
