import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { sendWhatsAppText, isWaOptedOut } from "@/lib/whatsapp/cloud-api";

const DEFAULT_RATE_PER_MINUTE = 20;

/**
 * Process queued WhatsApp campaign audience rows with consent, opt-out,
 * rate limiting, and honest delivery statuses (no fake "delivered").
 */
export async function processWhatsAppCampaignQueue(input: {
  accountId: string;
  campaignId?: string;
  limit?: number;
  ratePerMinute?: number;
}) {
  await ensureSeeded();
  const limit = Math.min(50, Math.max(1, input.limit ?? 10));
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

  for (const row of rows) {
    const campaign = await sqlOne<{
      id: string;
      message_body: string | null;
      skip_no_consent: boolean;
      account_id: string;
    }>(`select * from marketing_campaigns where id=$1 and account_id=$2`, [
      row.campaign_id,
      input.accountId,
    ]);
    if (!campaign?.message_body || !row.phone) {
      await sql(
        `update campaign_audience set status='failed', skip_reason='missing_phone_or_body'
         where id=$1 and account_id=$2`,
        [row.id, input.accountId],
      );
      failed += 1;
      continue;
    }

    if (campaign.skip_no_consent && row.lead_id) {
      const lead = await sqlOne<{ consent: boolean; whatsapp_consent: boolean | null }>(
        `select consent, whatsapp_consent from leads where account_id=$1 and id=$2`,
        [input.accountId, row.lead_id],
      );
      const ok =
        lead?.whatsapp_consent === true ||
        (lead?.whatsapp_consent == null && lead?.consent === true);
      if (!ok) {
        await sql(
          `update campaign_audience set status='skipped', skip_reason='no_consent'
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

    // Duplicate prevention: same campaign + phone already sent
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

    const body = campaign.message_body.replace(/\{\{name\}\}/gi, row.name || "there");
    const result = await sendWhatsAppText({
      accountId: input.accountId,
      toWaId: waId,
      body,
    });

    if (result.ok && result.simulated) {
      await sql(
        `update campaign_audience set
           status='demo_simulated', sent_at=now(),
           skip_reason='demo_not_delivered_to_meta'
         where id=$1 and account_id=$2`,
        [row.id, input.accountId],
      );
      demo += 1;
    } else if (result.ok) {
      await sql(
        `update campaign_audience set status='sent', sent_at=now(), skip_reason=null
         where id=$1 and account_id=$2`,
        [row.id, input.accountId],
      );
      sent += 1;
    } else {
      await sql(
        `update campaign_audience set status='failed', skip_reason=$3
         where id=$1 and account_id=$2`,
        [row.id, input.accountId, result.error.slice(0, 120)],
      );
      failed += 1;
    }

    await sql(
      `update marketing_campaigns set status='sending', started_at=coalesce(started_at, now())
       where id=$1 and account_id=$2`,
      [row.campaign_id, input.accountId],
    );
  }

  // Close campaigns with no remaining queued rows
  if (input.campaignId) {
    const left = await sqlOne<{ c: number }>(
      `select count(*)::int as c from campaign_audience
       where account_id=$1 and campaign_id=$2 and status='queued'`,
      [input.accountId, input.campaignId],
    );
    if ((left?.c || 0) === 0) {
      const stats = await sqlOne<{ sent: number; failed: number }>(
        `select
           count(*) filter (where status in ('sent','demo_simulated'))::int as sent,
           count(*) filter (where status='failed')::int as failed
         from campaign_audience where account_id=$1 and campaign_id=$2`,
        [input.accountId, input.campaignId],
      );
      await sql(
        `update marketing_campaigns set
           status='sent',
           sent_count=$3,
           failed_count=$4,
           completed_at=now()
         where account_id=$1 and id=$2`,
        [input.accountId, input.campaignId, stats?.sent || 0, stats?.failed || 0],
      );
    }
  }

  return { processed: rows.length, sent, failed, skipped, demo, rate_limited: false as const };
}
