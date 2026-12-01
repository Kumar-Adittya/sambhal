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

export async function GET() {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const campaigns = await getCampaigns(account.id);
  return NextResponse.json({ campaigns });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;

  const kind = String(body.kind || "attribution");
  if (kind === "message" || ["whatsapp", "email", "sms"].includes(String(body.channel || ""))) {
    if (String(body.channel || "") === "whatsapp") {
      const { assertCanCreateCampaign } = await import("@/lib/billing/entitlements");
      const gate = await assertCanCreateCampaign(account.id);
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

  const name = String(body.name || "").trim();
  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });

  const campaign_key =
    String(body.campaign_key || "").trim() ||
    slugify(name) ||
    `campaign_${Date.now()}`;

  const campaign = await sqlOne(
    `insert into marketing_campaigns (
      account_id, name, source, medium, campaign_key, listing_id, landing_path, spend_inr, channel, status
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,'attribution','draft')
    returning *`,
    [
      account.id,
      name,
      String(body.source || "other"),
      body.medium ?? null,
      campaign_key,
      body.listing_id ?? null,
      body.landing_path ?? `/site/${account.slug}`,
      Number(body.spend_inr || 0),
    ],
  );

  revalidatePath("/portal/campaigns");
  return NextResponse.json({ campaign }, { status: 201 });
}

async function createMessageCampaign(
  account: { id: string; slug: string; business_name?: string | null },
  body: Record<string, unknown>,
) {
  const channel = String(body.channel || "") as CampaignChannel;
  const sendNow = Boolean(body.send_now);
  const audienceRaw = Array.isArray(body.audience) ? (body.audience as AudienceRow[]) : [];
  const messageBody = String(body.message_body || "").trim();
  const messageSubject = body.message_subject != null ? String(body.message_subject).trim() : "";
  const scheduledAt = body.scheduled_at ? String(body.scheduled_at) : null;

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

  let audienceSource = String(body.audience_source || "import");
  if (!["system_leads", "import", "mixed"].includes(audienceSource)) {
    const hasLead = audience.some((a) => a.lead_id);
    const hasImport = audience.some((a) => !a.lead_id);
    audienceSource = hasLead && hasImport ? "mixed" : hasLead ? "system_leads" : "import";
  }

  const skipNoConsent = body.skip_no_consent !== false;
  const name = String(body.name || "").trim();
  const campaign_key =
    String(body.campaign_key || "").trim() ||
    `${channel}_${slugify(name)}_${Date.now().toString(36)}`;

  let templateId = body.template_id ? String(body.template_id) : null;
  if (templateId) {
    const tpl = await sqlOne(
      `select id from campaign_message_templates where account_id=$1 and id=$2 and active=true`,
      [account.id, templateId],
    );
    if (!tpl) templateId = null;
  }

  const status = sendNow ? "sending" : "scheduled";
  const scheduleTs = sendNow ? new Date().toISOString() : new Date(scheduledAt!).toISOString();

  const campaign = await sqlOne<{ id: string }>(
    `insert into marketing_campaigns (
      account_id, name, source, medium, campaign_key, listing_id, landing_path, spend_inr,
      channel, template_id, status, scheduled_at, message_subject, message_body,
      audience_source, audience_count, skip_no_consent, started_at
    ) values (
      $1,$2,$3,$4,$5,$6,$7,$8,
      $9,$10,$11,$12,$13,$14,
      $15,$16,$17,$18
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
    ],
  );

  if (!campaign) {
    return NextResponse.json({ error: "Failed to create campaign" }, { status: 500 });
  }

  let skipped = 0;
  let queued = 0;

  for (const row of audience) {
    let rowStatus = "queued";
    let skipReason: string | null = null;

    if (skipNoConsent && row.lead_id) {
      const lead = await sqlOne<{ consent: boolean; whatsapp_consent: boolean | null }>(
        `select consent, whatsapp_consent from leads where account_id=$1 and id=$2`,
        [account.id, row.lead_id],
      );
      const ok =
        channel !== "whatsapp" ||
        lead?.whatsapp_consent === true ||
        (lead?.whatsapp_consent == null && lead?.consent === true) ||
        (channel !== "whatsapp" && lead?.consent === true);
      if (channel === "whatsapp" && !ok) {
        rowStatus = "skipped";
        skipReason = "no_consent";
        skipped += 1;
      } else if (channel !== "whatsapp" && lead && !lead.consent) {
        rowStatus = "skipped";
        skipReason = "no_consent";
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

  let sendStats = { sent: 0, failed: 0, skipped, demo: 0, processed: 0 };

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
      failed: result.failed,
      skipped: skipped + result.skipped,
      demo: result.demo,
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
    // Email/SMS: queue only — no fake delivery confirmation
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
          note: "Recipients queued; delivery depends on configured provider",
        }),
      ],
    );
  }

  const fresh = await sqlOne(`select * from marketing_campaigns where id=$1`, [campaign.id]);
  revalidatePath("/portal/campaigns");
  return NextResponse.json(
    {
      campaign: fresh,
      stats: { ...sendStats, queued, audience: audience.length },
    },
    { status: 201 },
  );
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });

  if (body.action === "cancel") {
    const campaign = await sqlOne(
      `update marketing_campaigns set status='cancelled'
       where account_id=$1 and id=$2 and status in ('draft','scheduled','sending')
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
  const body = (await request.json()) as { id?: string };
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });
  await sql(`delete from marketing_campaigns where account_id=$1 and id=$2`, [
    account.id,
    body.id,
  ]);
  revalidatePath("/portal/campaigns");
  return NextResponse.json({ ok: true });
}
