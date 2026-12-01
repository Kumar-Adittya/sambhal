import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { getCampaignMessageTemplates } from "@/lib/queries";
import type { CampaignChannel } from "@/lib/campaigns";

const CHANNELS = new Set(["whatsapp", "email", "sms"]);

export async function GET(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const channel = new URL(request.url).searchParams.get("channel") || undefined;
  const templates = await getCampaignMessageTemplates(account.id, channel || undefined);
  return NextResponse.json({ templates });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;

  const channel = String(body.channel || "") as CampaignChannel;
  const name = String(body.name || "").trim();
  const messageBody = String(body.body || "").trim();
  const subject = body.subject != null ? String(body.subject).trim() : "";

  const errors: string[] = [];
  if (!CHANNELS.has(channel)) errors.push("Channel must be WhatsApp, Email, or SMS");
  if (!name) errors.push("Template name is required");
  if (!messageBody) errors.push("Message body is required");
  if (channel === "email" && !subject) errors.push("Email subject is required");
  if (errors.length) {
    return NextResponse.json({ error: errors.join(". ") }, { status: 400 });
  }

  const template = await sqlOne(
    `insert into campaign_message_templates
      (account_id, channel, name, subject, body, description, active)
     values ($1,$2,$3,$4,$5,$6,true)
     returning *`,
    [
      account.id,
      channel,
      name,
      channel === "email" ? subject : subject || null,
      messageBody,
      body.description ? String(body.description).trim() : null,
    ],
  );

  revalidatePath("/portal/campaigns");
  return NextResponse.json({ template }, { status: 201 });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const existing = await sqlOne<{ channel: string }>(
    `select channel from campaign_message_templates where account_id=$1 and id=$2`,
    [account.id, body.id],
  );
  if (!existing) return NextResponse.json({ error: "Template not found" }, { status: 404 });

  if (body.body !== undefined && !String(body.body).trim()) {
    return NextResponse.json({ error: "Message body is required" }, { status: 400 });
  }
  if (
    existing.channel === "email" &&
    body.subject !== undefined &&
    !String(body.subject).trim()
  ) {
    return NextResponse.json({ error: "Email subject is required" }, { status: 400 });
  }

  const template = await sqlOne(
    `update campaign_message_templates set
      name = coalesce($3, name),
      subject = coalesce($4, subject),
      body = coalesce($5, body),
      description = coalesce($6, description),
      active = coalesce($7, active),
      updated_at = now()
     where account_id=$1 and id=$2
     returning *`,
    [
      account.id,
      body.id,
      body.name != null ? String(body.name).trim() : null,
      body.subject != null ? String(body.subject).trim() : null,
      body.body != null ? String(body.body).trim() : null,
      body.description != null ? String(body.description).trim() : null,
      typeof body.active === "boolean" ? body.active : null,
    ],
  );

  revalidatePath("/portal/campaigns");
  return NextResponse.json({ template });
}

export async function DELETE(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as { id?: string };
  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });

  await sql(
    `update campaign_message_templates set active=false, updated_at=now()
     where account_id=$1 and id=$2`,
    [account.id, body.id],
  );
  revalidatePath("/portal/campaigns");
  return NextResponse.json({ ok: true });
}
