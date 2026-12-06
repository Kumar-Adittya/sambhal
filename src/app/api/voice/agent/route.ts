import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  claimNextRecipient,
  initiateAgentClickToCall,
  listCallHistory,
  saveDisposition,
  skipRecipient,
} from "@/lib/voice/agent-queue";
import type { VoiceDisposition } from "@/lib/voice/types";

export async function GET(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const url = new URL(request.url);
  if (url.searchParams.get("history") === "1") {
    const history = await listCallHistory(ctx.account.id, {
      campaignId: url.searchParams.get("campaign_id") || undefined,
      limit: Number(url.searchParams.get("limit") || 50),
    });
    return NextResponse.json({ history });
  }
  const recipient = await claimNextRecipient({
    accountId: ctx.account.id,
    userId: ctx.user.id,
    campaignId: url.searchParams.get("campaign_id"),
  });
  return NextResponse.json({ recipient });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  const action = String(body.action || "");

  try {
    if (action === "claim") {
      const recipient = await claimNextRecipient({
        accountId: ctx.account.id,
        userId: ctx.user.id,
        campaignId: body.campaign_id ? String(body.campaign_id) : null,
      });
      return NextResponse.json({ recipient });
    }
    if (action === "skip") {
      await skipRecipient({
        accountId: ctx.account.id,
        userId: ctx.user.id,
        recipientId: String(body.recipient_id || ""),
        reason: String(body.reason || "skipped"),
      });
      return NextResponse.json({ ok: true });
    }
    if (action === "call") {
      const result = await initiateAgentClickToCall({
        accountId: ctx.account.id,
        userId: ctx.user.id,
        recipientId: String(body.recipient_id || ""),
        agentNumber: String(body.agent_number || ""),
      });
      return NextResponse.json(result);
    }
    if (action === "disposition") {
      const result = await saveDisposition({
        accountId: ctx.account.id,
        userId: ctx.user.id,
        callId: String(body.call_id || ""),
        disposition: String(body.disposition || "") as VoiceDisposition,
        notes: body.notes ? String(body.notes) : undefined,
        followUpAt: body.follow_up_at ? String(body.follow_up_at) : null,
        leadStatus: body.lead_status ? String(body.lead_status) : null,
      });
      return NextResponse.json(result);
    }
    return NextResponse.json({ error: "unknown_action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "error" },
      { status: 400 },
    );
  }
}
