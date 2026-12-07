import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import {
  type AudienceRow,
  type CampaignChannel,
  validateAudienceForChannel,
  validateCampaignCreate,
} from "@/lib/campaigns";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { getCampaigns } from "@/lib/queries";
import { slugify } from "@/lib/utils";
import { processWhatsAppCampaignQueue } from "@/lib/whatsapp/campaign-send";
import { hasPromotionalChannelConsent } from "@/lib/communications/consent";
import { dispatchQueuedCampaign, estimateMessageCost } from "@/lib/communications/dispatch";
import { isClock, normalizeClock } from "@/lib/communications/sms";

export async function GET(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const id = new URL(request.url).searchParams.get("id");
  if (id) {
    const campaign = await sqlOne(
      `select * from marketing_campaigns
       where account_id=$1 and id=$2
         and coalesce(channel,'') in ('whatsapp','email','sms')`,
      [account.id, id],
    );
    if (!campaign) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const audience = await sql<{
      lead_id: string | null;
      name: string | null;
      phone: string | null;
      email: string | null;
      status: string;
    }>(
      `select lead_id, name, phone, email, status
       from campaign_audience
       where account_id=$1 and campaign_id=$2
       order by created_at`,
      [account.id, id],
    );
    return NextResponse.json({ campaign, audience });
  }
  const campaigns = await getCampaigns(account.id);
  return NextResponse.json({ campaigns });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const kind = String(body.kind || "message");
  if (kind === "attribution") {
    return NextResponse.json(
      { error: "Attribution campaigns have been removed" },
      { status: 410 },
    );
  }
  if (kind === "message" || ["whatsapp", "email", "sms"].includes(String(body.channel || ""))) {
    const channel = String(body.channel || "") as "whatsapp" | "email" | "sms";
    if (channel === "whatsapp" || channel === "email" || channel === "sms") {
      const { assertCanCreateMessageCampaign } = await import("@/lib/billing/entitlements");
      const gate = await assertCanCreateMessageCampaign(account.id, channel);
      if (!gate.allowed) {
        return NextResponse.json(
          {
            error: gate.reason,
            upgrade_required: true,
            plan: gate.planCode,
            feature: gate.feature,
          },
          { status: 402 },
        );
      }
    }
    return createMessageCampaign(account, body);
  }

  return NextResponse.json(
    { error: "Only WhatsApp, Email, or SMS message campaigns are supported" },
    { status: 400 },
  );
}

async function createMessageCampaign(
  account: { id: string; slug: string; business_name?: string | null },
  body: Record<string, unknown>,
) {
  const channel = String(body.channel || "") as CampaignChannel;
  let audienceRaw = Array.isArray(body.audience) ? (body.audience as AudienceRow[]) : [];
  const messageBody = String(body.message_body || "").trim();
  const messageSubject = body.message_subject != null ? String(body.message_subject).trim() : "";
  const scheduledAt = body.scheduled_at ? String(body.scheduled_at) : null;
  // Due schedules (including "schedule for now") process immediately — do not wait for cron.
  const scheduleDue =
    Boolean(scheduledAt) && !Number.isNaN(Date.parse(scheduledAt!)) && Date.parse(scheduledAt!) <= Date.now();
  const sendNow = Boolean(body.send_now) || scheduleDue;
  const requestedSource = String(body.audience_source || "import");
  const segmentId = body.segment_id ? String(body.segment_id) : "";
  let segmentMeta: { id: string; name: string } | null = null;

  if (requestedSource === "segment" || segmentId) {
    if (!segmentId) {
      return NextResponse.json({ error: "segment_id required" }, { status: 400 });
    }
    if (!["whatsapp", "email", "sms"].includes(channel)) {
      return NextResponse.json({ error: "Channel must be WhatsApp, Email, or SMS" }, { status: 400 });
    }
    const { getSegment, listAudienceContacts, parseAudienceFilter } = await import(
      "@/lib/communications/audience"
    );
    const segment = await getSegment(account.id, segmentId);
    if (!segment) {
      return NextResponse.json({ error: "Segment not found" }, { status: 404 });
    }
    const filters = parseAudienceFilter(segment.filters);
    if (!filters) {
      return NextResponse.json({ error: "Segment filters are invalid" }, { status: 400 });
    }
    const contacts = await listAudienceContacts(
      account.id,
      channel as "whatsapp" | "email" | "sms",
      filters,
    );
    audienceRaw = contacts.map((c) => ({
      lead_id: c.id,
      name: c.name,
      phone: c.whatsapp_number || c.mobile,
      email: c.email,
    }));
    segmentMeta = { id: segment.id, name: segment.name };
    if (!audienceRaw.length) {
      return NextResponse.json(
        { error: "No eligible contacts in this segment for the selected channel" },
        { status: 400 },
      );
    }
  }

  const errors = validateCampaignCreate({
    name: String(body.name || ""),
    channel,
    message_body: messageBody,
    message_subject: messageSubject,
    scheduled_at: scheduledAt,
    send_now: sendNow,
    audience: audienceRaw,
  });
  if (errors.length) {
    return NextResponse.json({ error: errors[0], errors }, { status: 400 });
  }

  const { ok: audience } = validateAudienceForChannel(channel, audienceRaw);
  if (!audience.length) {
    return NextResponse.json(
      { error: "No valid recipients for this channel" },
      { status: 400 },
    );
  }

  // DB check allows system_leads | import | mixed; segment resolves to CRM leads.
  let audienceSource = requestedSource === "segment" ? "system_leads" : requestedSource;
  if (!["system_leads", "import", "mixed"].includes(audienceSource)) {
    const hasLead = audience.some((a) => a.lead_id);
    const hasImport = audience.some((a) => !a.lead_id);
    audienceSource = hasLead && hasImport ? "mixed" : hasLead ? "system_leads" : "import";
  }

  if (body.confirm_launch !== true) {
    return NextResponse.json(
      { error: "Confirm the audience, consent, and wallet cost before launching" },
      { status: 400 },
    );
  }

  const launchOptions: Record<string, unknown> = {};
  if (segmentMeta) {
    launchOptions.segment_id = segmentMeta.id;
    launchOptions.segment_name = segmentMeta.name;
  }
  if (body.quiet_start || body.quiet_end) {
    const start = normalizeClock(String(body.quiet_start || ""));
    const end = normalizeClock(String(body.quiet_end || ""));
    if (!isClock(start) || !isClock(end)) {
      return NextResponse.json({ error: "Quiet hours must use HH:MM" }, { status: 400 });
    }
    launchOptions.quiet_hours = {
      start,
      end,
      timeZone: String(body.timezone || "Asia/Kolkata"),
    };
  }
  if (body.expires_at) {
    const expires = String(body.expires_at);
    if (Number.isNaN(Date.parse(expires))) {
      return NextResponse.json({ error: "Campaign expiry is invalid" }, { status: 400 });
    }
    launchOptions.expires_at = new Date(expires).toISOString();
  }

  const skipNoConsent = body.skip_no_consent !== false;
  const name = String(body.name || "").trim();
  const campaign_key =
    String(body.campaign_key || "").trim() ||
    `${channel}_${slugify(name)}_${Date.now().toString(36)}`;

  let templateId = body.template_id ? String(body.template_id) : null;
  let metaTemplateName =
    body.meta_template_name != null ? String(body.meta_template_name).trim() : "";
  let metaTemplateLanguage =
    body.meta_template_language != null
      ? String(body.meta_template_language).trim() || "en"
      : "en";

  if (templateId) {
    const tpl = await sqlOne<{
      id: string;
      meta_template_name: string | null;
      meta_template_language: string | null;
    }>(
      `select id, meta_template_name, meta_template_language
       from campaign_message_templates
       where account_id=$1 and id=$2 and active=true`,
      [account.id, templateId],
    );
    if (!tpl) templateId = null;
    else if (!metaTemplateName && tpl.meta_template_name?.trim()) {
      metaTemplateName = tpl.meta_template_name.trim();
      metaTemplateLanguage =
        (tpl.meta_template_language || metaTemplateLanguage).trim() || "en";
    }
  }

  if (channel === "whatsapp") {
    if (!metaTemplateName) {
      return NextResponse.json(
        {
          error:
            "WhatsApp campaigns require an approved Meta template. Sync templates under WhatsApp → WA templates, then select one.",
        },
        { status: 400 },
      );
    }
    const metaTpl = await sqlOne<{
      name: string;
      language: string;
      status: string;
      components: unknown;
    }>(
      `select name, language, status, components from wa_message_templates
       where account_id=$1 and name=$2
         and (language=$3 or $3 = '')
       order by case when language=$3 then 0 else 1 end,
                case when lower(status)='approved' then 0 else 1 end
       limit 1`,
      [account.id, metaTemplateName, metaTemplateLanguage],
    );
    if (!metaTpl || String(metaTpl.status || "").toLowerCase() !== "approved") {
      return NextResponse.json(
        {
          error: `Meta template "${metaTemplateName}" is missing or not approved. Sync from Meta and pick an approved template.`,
        },
        { status: 400 },
      );
    }
    const { planWhatsAppTemplateSend } = await import("@/lib/whatsapp/templates");
    const plan = planWhatsAppTemplateSend({
      components: metaTpl.components,
      templateName: metaTpl.name,
      bodyParams: ["there"],
      customerName: "there",
    });
    if (!plan.ok) {
      return NextResponse.json(
        {
          error:
            plan.error ||
            "This Meta template needs media (image/video/carousel) that campaigns cannot attach. Pick hello_world or another text-only template.",
          code: plan.code,
        },
        { status: 400 },
      );
    }
    metaTemplateName = metaTpl.name;
    metaTemplateLanguage = metaTpl.language;
  } else {
    metaTemplateName = "";
    metaTemplateLanguage = "";
  }

  const status = sendNow ? "sending" : "scheduled";
  const scheduleTs = sendNow ? new Date().toISOString() : new Date(scheduledAt!).toISOString();

  const campaign = await sqlOne<{ id: string }>(
    `insert into marketing_campaigns (
      account_id, name, source, medium, campaign_key, listing_id, landing_path, spend_inr,
      channel, template_id, status, scheduled_at, message_subject, message_body,
      audience_source, audience_count, skip_no_consent, started_at,
      meta_template_name, meta_template_language
    ) values (
      $1,$2,$3,$4,$5,$6,$7,$8,
      $9,$10,$11,$12,$13,$14,
      $15,$16,$17,$18,
      $19,$20
    )
    returning *`,
    [
      account.id,
      name,
      String(body.source || channel),
      body.medium ?? "message",
      campaign_key,
      body.listing_id ?? null,
      body.landing_path ?? `/site/${account.slug}`,
      Number(body.spend_inr || 0),
      channel,
      templateId,
      status,
      scheduleTs,
      channel === "email" ? messageSubject : messageSubject || null,
      messageBody,
      audienceSource,
      audience.length,
      skipNoConsent,
      sendNow ? new Date().toISOString() : null,
      metaTemplateName || null,
      metaTemplateName ? metaTemplateLanguage || null : null,
    ],
  );

  if (!campaign) {
    return NextResponse.json({ error: "Failed to create campaign" }, { status: 500 });
  }

  const estimate = await estimateMessageCost({
    channel,
    body: messageBody,
    recipients: audience.length,
  });
  await sql(
    `update marketing_campaigns
     set options = $3::jsonb,
         estimated_cost_paise = $4
     where account_id = $1 and id = $2`,
    [
      account.id,
      campaign.id,
      JSON.stringify(launchOptions),
      estimate.error ? 0 : estimate.totalPaise,
    ],
  );

  let skipped = 0;
  let queued = 0;

  for (const row of audience) {
    let rowStatus = "queued";
    let skipReason: string | null = null;

    if (skipNoConsent) {
      const ok = await hasPromotionalChannelConsent({
        accountId: account.id,
        channel,
        leadId: row.lead_id,
        phone: row.phone,
        email: row.email,
      });
      if (!ok) {
        rowStatus = "skipped";
        skipReason = "no_channel_consent";
        skipped += 1;
      }
    }

    if (rowStatus === "queued") queued += 1;

    await sql(
      `insert into campaign_audience
        (account_id, campaign_id, lead_id, name, phone, email, status, skip_reason, sent_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        account.id,
        campaign.id,
        row.lead_id || null,
        row.name || null,
        row.phone || null,
        row.email || null,
        rowStatus,
        skipReason,
        null,
      ],
    );
  }

  let sendStats: Record<string, unknown> = {
    sent: 0,
    failed: 0,
    skipped,
    demo: 0,
    processed: 0,
  };

  if (sendNow && channel === "whatsapp") {
    await sql(
      `update marketing_campaigns set status='sending', started_at=now()
       where account_id=$1 and id=$2`,
      [account.id, campaign.id],
    );
    const result = await processWhatsAppCampaignQueue({
      accountId: account.id,
      campaignId: campaign.id,
      limit: 50,
    });
    sendStats = {
      sent: result.sent,
      accepted: result.sent + result.demo,
      failed: result.failed,
      skipped: skipped + result.skipped,
      demo: result.demo,
      blocked: result.blocked,
      processed: result.processed,
    };
    await sql(
      `insert into campaign_events (account_id, campaign_id, event_type, meta)
       values ($1,$2,'message_blast', $3::jsonb)`,
      [
        account.id,
        campaign.id,
        JSON.stringify({
          channel,
          ...sendStats,
          queued,
          audience: audience.length,
          note: "demo_simulated is not Meta-delivered",
        }),
      ],
    );
  } else if (sendNow && channel !== "whatsapp") {
    await sql(
      `update marketing_campaigns set
         status='sending',
         started_at=now()
       where account_id=$1 and id=$2`,
      [account.id, campaign.id],
    );
    await sql(
      `insert into campaign_events (account_id, campaign_id, event_type, meta)
       values ($1,$2,'message_blast', $3::jsonb)`,
      [
        account.id,
        campaign.id,
        JSON.stringify({
          channel,
          queued,
          skipped,
          audience: audience.length,
          note: "Recipients queued. Acceptance is not delivery.",
        }),
      ],
    );
    sendStats = await dispatchQueuedCampaign(account.id, campaign.id);
  }

  const priced = await estimateMessageCost({
    channel,
    body: messageBody,
    recipients: queued,
  });
  await sql(
    `update marketing_campaigns
     set estimated_cost_paise = $3
     where account_id = $1 and id = $2`,
    [account.id, campaign.id, priced.error ? 0 : priced.totalPaise],
  );

  const fresh = await sqlOne(
    `select * from marketing_campaigns where account_id=$1 and id=$2`,
    [account.id, campaign.id],
  );
  revalidatePath("/portal/campaigns");
  return NextResponse.json(
    {
      campaign: fresh,
      stats: { ...sendStats, queued, audience: audience.length },
      estimate: priced.error ? { error: priced.error } : priced,
    },
    { status: 201 },
  );
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });

  if (body.action === "cancel") {
    const campaign = await sqlOne(
      `update marketing_campaigns set status='cancelled'
       where account_id=$1 and id=$2 and status in ('draft','scheduled','sending','paused')
       returning *`,
      [account.id, body.id],
    );
    if (!campaign) {
      return NextResponse.json({ error: "Campaign cannot be cancelled" }, { status: 400 });
    }
    await sql(
      `update campaign_audience set status='skipped', skip_reason='cancelled'
       where account_id=$1 and campaign_id=$2 and status in ('pending','queued')`,
      [account.id, body.id],
    );
    revalidatePath("/portal/campaigns");
    return NextResponse.json({ campaign });
  }

  if (body.action === "run_now") {
    const existing = await sqlOne<{
      id: string;
      channel: string | null;
      status: string;
      meta_template_name: string | null;
    }>(
      `select id, channel, status, meta_template_name from marketing_campaigns
       where account_id=$1 and id=$2
         and status in ('scheduled','sending','paused','sent')
         and coalesce(channel,'') in ('whatsapp','email','sms')`,
      [account.id, body.id],
    );
    if (!existing) {
      return NextResponse.json({ error: "Campaign cannot be run now" }, { status: 400 });
    }

    let bindName =
      body.meta_template_name != null ? String(body.meta_template_name).trim() : "";
    let bindLang =
      body.meta_template_language != null
        ? String(body.meta_template_language).trim()
        : "";
    if (existing.channel === "whatsapp" && (bindName || !existing.meta_template_name)) {
      if (!bindName) {
        return NextResponse.json(
          {
            error:
              "This WhatsApp campaign has no Meta template mapped. Pass meta_template_name (approved) or recreate the campaign with a synced template.",
          },
          { status: 400 },
        );
      }
      const metaTpl = await sqlOne<{
        name: string;
        language: string;
        status: string;
        components: unknown;
      }>(
        `select name, language, status, components from wa_message_templates
         where account_id=$1 and name=$2
         order by case when language=$3 then 0 else 1 end,
                  case when lower(status)='approved' then 0 else 1 end
         limit 1`,
        [account.id, bindName, bindLang || "en_US"],
      );
      if (!metaTpl || String(metaTpl.status || "").toLowerCase() !== "approved") {
        return NextResponse.json(
          { error: `Meta template "${bindName}" is missing or not approved` },
          { status: 400 },
        );
      }
      const { planWhatsAppTemplateSend } = await import("@/lib/whatsapp/templates");
      const plan = planWhatsAppTemplateSend({
        components: metaTpl.components,
        templateName: metaTpl.name,
        bodyParams: ["there"],
        customerName: "there",
      });
      if (!plan.ok) {
        return NextResponse.json(
          {
            error:
              plan.error ||
              "This Meta template needs media campaigns cannot attach. Use a text-only template.",
            code: plan.code,
          },
          { status: 400 },
        );
      }
      bindName = metaTpl.name;
      bindLang = metaTpl.language;
      await sql(
        `update marketing_campaigns set
           meta_template_name=$3,
           meta_template_language=$4
         where account_id=$1 and id=$2`,
        [account.id, existing.id, bindName, bindLang],
      );
    }

    await sql(
      `update marketing_campaigns set
         status='sending',
         scheduled_at=least(coalesce(scheduled_at, now()), now()),
         started_at=coalesce(started_at, now()),
         completed_at=null
       where account_id=$1 and id=$2`,
      [account.id, existing.id],
    );
    // Re-queue any non-delivered rows so Run now can retry gate failures.
    await sql(
      `update campaign_audience set status='queued', skip_reason=null
       where account_id=$1 and campaign_id=$2
         and status not in ('sent', 'demo_simulated')`,
      [account.id, existing.id],
    );
    let stats: Record<string, unknown> = {};
    if (existing.channel === "whatsapp") {
      const result = await processWhatsAppCampaignQueue({
        accountId: account.id,
        campaignId: existing.id,
        limit: 50,
      });
      stats = {
        sent: result.sent,
        accepted: result.sent + result.demo,
        failed: result.failed,
        skipped: result.skipped,
        demo: result.demo,
        blocked: result.blocked,
        processed: result.processed,
        channel_disabled: "channel_disabled" in result ? result.channel_disabled : false,
        rate_limited: "rate_limited" in result ? result.rate_limited : false,
      };
    } else {
      stats = await dispatchQueuedCampaign(account.id, existing.id);
    }
    const audienceDiag = await sql<{ status: string; skip_reason: string | null; c: number }>(
      `select status, skip_reason, count(*)::int as c
       from campaign_audience
       where account_id=$1 and campaign_id=$2
       group by status, skip_reason
       order by status, skip_reason`,
      [account.id, existing.id],
    );
    // If the queue is empty after Run now (including already-delivered rows),
    // close the campaign so UI does not stay stuck on "sending".
    const queuedLeft = await sqlOne<{ c: number }>(
      `select count(*)::int as c from campaign_audience
       where account_id=$1 and campaign_id=$2 and status='queued'`,
      [account.id, existing.id],
    );
    if ((queuedLeft?.c || 0) === 0) {
      const statsRow = await sqlOne<{ sent: number; failed: number; spent: number }>(
        `select
           count(*) filter (where status in ('sent','demo_simulated'))::int as sent,
           count(*) filter (where status='failed')::int as failed,
           (select coalesce(-sum(amount_paise), 0) from wallet_transactions
             where account_id = $1 and campaign_id = $2
               and type in ('reserve', 'release')) as spent
         from campaign_audience where account_id=$1 and campaign_id=$2`,
        [account.id, existing.id],
      );
      if ((statsRow?.sent || 0) + (statsRow?.failed || 0) > 0) {
        await sql(
          `update marketing_campaigns set
             status='sent',
             sent_count=$3,
             failed_count=$4,
             actual_cost_paise=$5,
             completed_at=coalesce(completed_at, now())
           where account_id=$1 and id=$2 and status in ('sending','scheduled','paused')`,
          [
            account.id,
            existing.id,
            statsRow?.sent || 0,
            statsRow?.failed || 0,
            statsRow?.spent || 0,
          ],
        );
      }
    }
    const campaign = await sqlOne(
      `select * from marketing_campaigns where account_id=$1 and id=$2`,
      [account.id, existing.id],
    );
    revalidatePath("/portal/campaigns");
    return NextResponse.json({ campaign, stats, audience: audienceDiag });
  }

  if (body.action === "pause" || body.action === "resume") {
    if (body.action === "pause") {
      const campaign = await sqlOne(
        `update marketing_campaigns set status = 'paused'
         where account_id = $1 and id = $2 and status in ('scheduled', 'sending')
         returning *`,
        [account.id, body.id],
      );
      if (!campaign) {
        return NextResponse.json({ error: "Campaign cannot change status" }, { status: 400 });
      }
      revalidatePath("/portal/campaigns");
      return NextResponse.json({ campaign });
    }
    const existing = await sqlOne<{ scheduled_at: string | null }>(
      `select scheduled_at from marketing_campaigns
       where account_id = $1 and id = $2 and status = 'paused'`,
      [account.id, body.id],
    );
    if (!existing) {
      return NextResponse.json({ error: "Campaign cannot change status" }, { status: 400 });
    }
    const next =
      existing.scheduled_at && Date.parse(existing.scheduled_at) > Date.now()
        ? "scheduled"
        : "sending";
    const campaign = await sqlOne(
      `update marketing_campaigns set status = $3
       where account_id = $1 and id = $2 and status = 'paused'
       returning *`,
      [account.id, body.id, next],
    );
    revalidatePath("/portal/campaigns");
    return NextResponse.json({ campaign });
  }

  if (body.action === "duplicate") {
    const source = await sqlOne<{ id: string; channel: string | null }>(
      `select id, channel from marketing_campaigns where account_id = $1 and id = $2`,
      [account.id, body.id],
    );
    if (!source) return NextResponse.json({ error: "not_found" }, { status: 404 });
    if (!["whatsapp", "email", "sms"].includes(source.channel || "")) {
      return NextResponse.json(
        { error: "Only message campaigns can be duplicated" },
        { status: 400 },
      );
    }
    const copy = await sqlOne(
      `insert into marketing_campaigns (
         account_id, name, source, medium, campaign_key, listing_id, landing_path, spend_inr,
         channel, template_id, status, message_subject, message_body, audience_source,
         audience_count, skip_no_consent, options,
         meta_template_name, meta_template_language, wa_connection_id, wa_phone_number_id
       )
       select account_id, name || ' copy', source, medium, campaign_key || '_copy_' || substr(gen_random_uuid()::text, 1, 8),
              listing_id, landing_path, 0, channel, template_id, 'draft', message_subject, message_body,
              audience_source, audience_count, skip_no_consent, options,
              meta_template_name, meta_template_language, wa_connection_id, wa_phone_number_id
       from marketing_campaigns
       where account_id = $1 and id = $2
         and coalesce(channel,'') in ('whatsapp','email','sms')
       returning *`,
      [account.id, body.id],
    );
    if (copy && typeof copy === "object" && "id" in copy) {
      await sql(
        `insert into campaign_audience (account_id, campaign_id, lead_id, name, phone, email, status, skip_reason)
         select account_id, $3, lead_id, name, phone, email, 'queued', null
         from campaign_audience
         where account_id = $1 and campaign_id = $2 and status <> 'skipped'`,
        [account.id, body.id, (copy as { id: string }).id],
      );
    }
    revalidatePath("/portal/campaigns");
    return NextResponse.json({ campaign: copy }, { status: 201 });
  }

  if (body.action === "update") {
    const existing = await sqlOne<{
      id: string;
      status: string;
      channel: string | null;
    }>(
      `select id, status, channel from marketing_campaigns
       where account_id=$1 and id=$2
         and status in ('draft','scheduled')
         and coalesce(channel,'') in ('whatsapp','email','sms')`,
      [account.id, body.id],
    );
    if (!existing) {
      return NextResponse.json(
        { error: "Only draft or scheduled campaigns can be edited" },
        { status: 400 },
      );
    }

    const saveAsDraft = body.save_as_draft === true;
    const sendNow = Boolean(body.send_now) && !saveAsDraft;
    const scheduledAt = body.scheduled_at ? String(body.scheduled_at) : null;
    if (!saveAsDraft && !sendNow) {
      if (!scheduledAt || Number.isNaN(Date.parse(scheduledAt))) {
        return NextResponse.json({ error: "Schedule date/time is required" }, { status: 400 });
      }
    }

    let metaTemplateName =
      body.meta_template_name != null ? String(body.meta_template_name).trim() : "";
    let metaTemplateLanguage =
      body.meta_template_language != null
        ? String(body.meta_template_language).trim() || "en"
        : "en";
    if ((existing.channel || "") === "whatsapp" && !saveAsDraft) {
      if (!metaTemplateName) {
        return NextResponse.json(
          { error: "WhatsApp campaigns require an approved Meta template" },
          { status: 400 },
        );
      }
      const metaTpl = await sqlOne<{ name: string; language: string; status: string }>(
        `select name, language, status from wa_message_templates
         where account_id=$1 and name=$2
         order by case when language=$3 then 0 else 1 end,
                  case when lower(status)='approved' then 0 else 1 end
         limit 1`,
        [account.id, metaTemplateName, metaTemplateLanguage],
      );
      if (!metaTpl || String(metaTpl.status || "").toLowerCase() !== "approved") {
        return NextResponse.json(
          { error: `Meta template "${metaTemplateName}" is missing or not approved` },
          { status: 400 },
        );
      }
      metaTemplateName = metaTpl.name;
      metaTemplateLanguage = metaTpl.language;
    }

    const name = body.name != null ? String(body.name).trim() : null;
    const messageBody = body.message_body != null ? String(body.message_body).trim() : null;
    const messageSubject =
      body.message_subject != null ? String(body.message_subject).trim() : null;
    const nextStatus = saveAsDraft ? "draft" : sendNow ? "sending" : "scheduled";
    const scheduleTs = sendNow
      ? new Date().toISOString()
      : scheduledAt
        ? new Date(scheduledAt).toISOString()
        : null;

    await sql(
      `update marketing_campaigns set
         name = coalesce($3, name),
         message_body = coalesce($4, message_body),
         message_subject = coalesce($5, message_subject),
         template_id = coalesce($6, template_id),
         meta_template_name = coalesce($7, meta_template_name),
         meta_template_language = coalesce($8, meta_template_language),
         skip_no_consent = coalesce($9, skip_no_consent),
         status = $10,
         scheduled_at = coalesce($11, scheduled_at),
         started_at = case when $10 = 'sending' then coalesce(started_at, now()) else started_at end,
         completed_at = null
       where account_id=$1 and id=$2`,
      [
        account.id,
        existing.id,
        name,
        messageBody,
        messageSubject,
        body.template_id != null ? String(body.template_id) : null,
        metaTemplateName || null,
        metaTemplateName ? metaTemplateLanguage : null,
        typeof body.skip_no_consent === "boolean" ? body.skip_no_consent : null,
        nextStatus,
        scheduleTs,
      ],
    );

    const leadIds = Array.isArray(body.lead_ids)
      ? (body.lead_ids as unknown[]).map((id) => String(id)).filter(Boolean)
      : [];
    if (leadIds.length) {
      await sql(`delete from campaign_audience where account_id=$1 and campaign_id=$2`, [
        account.id,
        existing.id,
      ]);
      const channel = (existing.channel || "whatsapp") as "whatsapp" | "email" | "sms";
      const contacts = await sql<{
        id: string;
        name: string;
        mobile: string;
        whatsapp_number: string | null;
        email: string | null;
      }>(
        `select id, name, mobile, whatsapp_number, email
         from leads where account_id=$1 and id = any($2::uuid[])`,
        [account.id, leadIds],
      );
      for (const row of contacts) {
        await sql(
          `insert into campaign_audience
            (account_id, campaign_id, lead_id, name, phone, email, status, skip_reason)
           values ($1,$2,$3,$4,$5,$6,'queued',null)`,
          [
            account.id,
            existing.id,
            row.id,
            row.name,
            channel === "email" ? row.mobile : row.whatsapp_number || row.mobile,
            row.email,
          ],
        );
      }
      await sql(
        `update marketing_campaigns set audience_count=$3, audience_source='system_leads'
         where account_id=$1 and id=$2`,
        [account.id, existing.id, contacts.length],
      );
    }

    let stats: Record<string, unknown> = {};
    const due =
      sendNow ||
      (nextStatus === "scheduled" &&
        scheduleTs &&
        Date.parse(scheduleTs) <= Date.now());
    if (!saveAsDraft && due) {
      await sql(
        `update marketing_campaigns set status='sending', started_at=coalesce(started_at, now())
         where account_id=$1 and id=$2`,
        [account.id, existing.id],
      );
      await sql(
        `update campaign_audience set status='queued', skip_reason=null
         where account_id=$1 and campaign_id=$2
           and status not in ('sent', 'demo_simulated')`,
        [account.id, existing.id],
      );
      if ((existing.channel || "") === "whatsapp") {
        const result = await processWhatsAppCampaignQueue({
          accountId: account.id,
          campaignId: existing.id,
          limit: 50,
        });
        stats = {
          sent: result.sent,
          accepted: result.sent + result.demo,
          failed: result.failed,
          skipped: result.skipped,
          processed: result.processed,
        };
      } else {
        stats = await dispatchQueuedCampaign(account.id, existing.id);
      }
    }

    const campaign = await sqlOne(
      `select * from marketing_campaigns where account_id=$1 and id=$2`,
      [account.id, existing.id],
    );
    revalidatePath("/portal/campaigns");
    return NextResponse.json({ campaign, stats });
  }

  const campaign = await sqlOne(
    `update marketing_campaigns set
      name = coalesce($3, name),
      source = coalesce($4, source),
      medium = coalesce($5, medium),
      spend_inr = coalesce($6, spend_inr),
      landing_path = coalesce($7, landing_path),
      listing_id = coalesce($8, listing_id)
     where account_id=$1 and id=$2
     returning *`,
    [
      account.id,
      body.id,
      body.name ?? null,
      body.source ?? null,
      body.medium ?? null,
      body.spend_inr != null ? Number(body.spend_inr) : null,
      body.landing_path ?? null,
      body.listing_id ?? null,
    ],
  );

  revalidatePath("/portal/campaigns");
  return NextResponse.json({ campaign });
}

export async function DELETE(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  let body: { id?: string };
  try {
    body = (await request.json()) as { id?: string };
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const existing = await sqlOne<{ status: string; sent_count: number }>(
    `select status, coalesce(sent_count, 0) as sent_count
     from marketing_campaigns where account_id=$1 and id=$2`,
    [account.id, body.id],
  );
  if (!existing) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (["sending", "sent"].includes(existing.status) || Number(existing.sent_count || 0) > 0) {
    return NextResponse.json(
      { error: "Campaigns that have already run cannot be deleted" },
      { status: 400 },
    );
  }
  const deleted = await sqlOne(
    `delete from marketing_campaigns where account_id=$1 and id=$2 returning id`,
    [account.id, body.id],
  );
  if (!deleted) return NextResponse.json({ error: "not_found" }, { status: 404 });
  revalidatePath("/portal/campaigns");
  return NextResponse.json({ ok: true });
}
