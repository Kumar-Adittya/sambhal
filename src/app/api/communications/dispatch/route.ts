import { NextResponse } from "next/server";
import { dispatchQueuedCampaign } from "@/lib/communications/dispatch";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";

export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const body = (await request.json().catch(() => null)) as { campaign_id?: string } | null;
  const campaignId = String(body?.campaign_id || "");
  if (!campaignId) return NextResponse.json({ error: "campaign_id required" }, { status: 400 });
  const result = await dispatchQueuedCampaign(ctx.account.id, campaignId);
  if ("error" in result && result.error === "not_found") {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json(result);
}
