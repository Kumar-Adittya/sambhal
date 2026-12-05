import { getAccountEntitlements, getUsageSnapshot } from "@/lib/billing/entitlements";
import { getActiveSubscription } from "@/lib/billing/subscriptions";
import { listSegments } from "@/lib/communications/audience";
import { asPaise } from "@/lib/communications/money";
import { channelVerificationStatus } from "@/lib/communications/providers";
import {
  getWalletSummary,
  listWalletTransactions,
} from "@/lib/communications/wallet";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";

export async function getCommunicationOverview(accountId: string) {
  await ensureSeeded();
  const [
    walletSummary,
    campaigns,
    messages,
    subscription,
    entitlements,
    usage,
    transactions,
    segments,
    contacts,
  ] = await Promise.all([
    getWalletSummary(accountId),
    sqlOne<{
      total: number;
      draft: number;
      scheduled: number;
      sending: number;
      sent: number;
      failed: number;
      paused: number;
    }>(
      `select
         count(*)::int as total,
         count(*) filter (where status = 'draft')::int as draft,
         count(*) filter (where status = 'scheduled')::int as scheduled,
         count(*) filter (where status = 'sending')::int as sending,
         count(*) filter (where status = 'sent')::int as sent,
         count(*) filter (where status = 'failed')::int as failed,
         count(*) filter (where status = 'paused')::int as paused
       from marketing_campaigns
       where account_id = $1 and channel in ('sms', 'email', 'whatsapp')`,
      [accountId],
    ),
    sql<{
      channel: string;
      accepted: number;
      delivered: number;
      failed: number;
      reads: number;
      clicks: number;
    }>(
      `select channel,
         count(*) filter (where status in ('accepted', 'delivered', 'read'))::int as accepted,
         count(*) filter (where status in ('delivered', 'read'))::int as delivered,
         count(*) filter (where status in ('failed', 'bounced', 'complained', 'reconcile'))::int as failed,
         count(*) filter (where status = 'read')::int as reads,
         coalesce(sum(click_count), 0)::int as clicks
       from campaign_messages
       where account_id = $1
       group by channel`,
      [accountId],
    ),
    getActiveSubscription(accountId),
    getAccountEntitlements(accountId),
    getUsageSnapshot(accountId),
    listWalletTransactions(accountId, { limit: 20 }),
    listSegments(accountId),
    sqlOne<{
      total: number;
      sms_ready: number;
      email_ready: number;
      whatsapp_ready: number;
    }>(
      `select
         count(*)::int as total,
         count(*) filter (
           where sms_consent is true
              or exists (
                select 1 from communication_preferences p
                where p.account_id = leads.account_id and p.mobile = leads.mobile and p.sms_opt_in is true
              )
         )::int as sms_ready,
         count(*) filter (
           where email_consent is true
              or exists (
                select 1 from communication_preferences p
                where p.account_id = leads.account_id
                  and lower(p.email) = lower(leads.email)
                  and p.email_opt_in is true
              )
         )::int as email_ready,
         count(*) filter (
           where whatsapp_consent is true
              or exists (
                select 1 from communication_preferences p
                where p.account_id = leads.account_id and p.mobile = leads.mobile and p.whatsapp_opt_in is true
              )
         )::int as whatsapp_ready
       from leads
       where account_id = $1`,
      [accountId],
    ),
  ]);

  const maxCampaigns = Number(entitlements.features.max_campaigns_per_month || 0);
  const {
    campaignSpend: campaignSpendRows,
    creditsIssuedPaise,
    campaignSpendPaise,
    fundingSource,
    ...wallet
  } = walletSummary;

  return {
    wallet,
    walletExtras: {
      creditsIssuedPaise,
      campaignSpendPaise,
      fundingSource,
      campaignSpend: campaignSpendRows,
    },
    campaigns: campaigns || {
      total: 0,
      draft: 0,
      scheduled: 0,
      sending: 0,
      sent: 0,
      failed: 0,
      paused: 0,
    },
    channels: messages,
    spentPaise: asPaise(walletSummary.usageSettledPaise ?? campaignSpendPaise),
    verification: channelVerificationStatus(),
    tracking: {
      delivery: "Counts change only after a verified provider webhook. Acceptance is not delivery.",
      clicks: "Click totals count webhook events once. Email click tracking is not live.",
      reads: "Read receipts apply to WhatsApp after a signed webhook. SMS has no read receipt.",
    },
    subscription: {
      planCode: entitlements.planCode,
      planName: subscription?.plan_name || entitlements.planCode,
      status: subscription?.status || entitlements.status,
      periodEnd: subscription?.current_period_end || entitlements.currentPeriodEnd,
      whatsappCampaigns: Boolean(entitlements.features.whatsapp_campaigns),
      campaignsUsed: usage.campaigns,
      campaignsLimit: maxCampaigns,
    },
    audience: {
      contacts: contacts?.total ?? 0,
      smsReady: contacts?.sms_ready ?? 0,
      emailReady: contacts?.email_ready ?? 0,
      whatsappReady: contacts?.whatsapp_ready ?? 0,
      segments: segments.length,
    },
    transactions,
    segments,
  };
}
