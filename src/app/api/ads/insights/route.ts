import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { requireFeature } from "@/lib/billing/feature-governance";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { clientIp } from "@/lib/security/rate-limit";
import {
  enqueueInsightsSync,
  insightsStale,
  listInsights,
  processInsightsSyncJobs,
} from "@/lib/ads/insights";

export const runtime = "nodejs";

export async function GET(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const gate = await requireFeature(ctx.account.id, "meta_ads_insights");
  if (!gate.allowed) return NextResponse.json(gate, { status: 402 });

  const url = new URL(request.url);
  const campaignId = url.searchParams.get("campaign_id");
  const objectType = url.searchParams.get("object_type") || undefined;
  const [rows, stale] = await Promise.all([
    listInsights(ctx.account.id, {
      campaignId: campaignId || undefined,
      objectType,
    }),
    insightsStale(ctx.account.id),
  ]);
  return NextResponse.json({
    insights: rows,
    stale,
    note: "Unavailable metrics are listed explicitly — null is not the same as zero spend.",
  });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const limited = enforceRateLimit(
    request,
    "dealer_api",
    `ads-insights:${clientIp(request)}`,
  );
  if (limited) return limited;

  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const gate = await requireFeature(ctx.account.id, "meta_ads_insights");
  if (!gate.allowed) return NextResponse.json(gate, { status: 402 });

  const body = (await request.json()) as Record<string, unknown>;
  const action = String(body.action || "refresh");

  if (action === "refresh") {
    const enqueued = await enqueueInsightsSync({
      accountId: ctx.account.id,
      trigger: "manual",
      datePreset: body.date_preset ? String(body.date_preset) : "last_7d",
      timeRange:
        body.since && body.until
          ? { since: String(body.since), until: String(body.until) }
          : null,
    });
    if (!enqueued.ok) {
      return NextResponse.json(enqueued, { status: 400 });
    }
    const processed = await processInsightsSyncJobs(3);
    return NextResponse.json({ ok: true, jobId: enqueued.jobId, processed });
  }

  if (action === "process_queue") {
    const processed = await processInsightsSyncJobs(
      body.limit != null ? Number(body.limit) : 5,
    );
    return NextResponse.json({ ok: true, processed });
  }

  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
