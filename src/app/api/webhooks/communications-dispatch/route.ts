import { NextResponse } from "next/server";
import { dispatchDueCampaigns } from "@/lib/communications/dispatch";
import { webhookSecretMatches } from "@/lib/communications/meta-signature";
import { reclaimInterruptedMessageSends } from "@/lib/communications/reclaim";
import { ensureSeeded, sql } from "@/lib/db";
import { acquireWorkerLease, releaseWorkerLease } from "@/lib/jobs/worker-lease";
import { processWhatsAppCampaignQueue } from "@/lib/whatsapp/campaign-send";
import { reclaimStaleJobs } from "@/lib/jobs/recovery";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Cron / worker entry for campaign dispatch.
 * Requires x-sambhal-webhook-secret = COMM_DISPATCH_SECRET.
 * Lease lock prevents overlapping runs.
 */
export async function POST(request: Request) {
  await ensureSeeded();
  const provided =
    request.headers.get("x-sambhal-webhook-secret") ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    null;
  const expected =
    process.env.COMM_DISPATCH_SECRET?.trim() || process.env.CRON_SECRET?.trim() || "";
  if (!webhookSecretMatches(expected, provided)) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }

  const lease = await acquireWorkerLease({
    leaseName: "communications_dispatch",
    ttlSeconds: 90,
  });
  if (!lease.ok) {
    return NextResponse.json(
      { ok: true, skipped: true, reason: "lease_held" },
      { status: 200 },
    );
  }

  try {
    await reclaimStaleJobs().catch(() => null);
    const reclaimed = await reclaimInterruptedMessageSends();
    const results = await dispatchDueCampaigns();
    const whatsappAccounts = await sql<{ account_id: string }>(
      `select distinct account_id
       from marketing_campaigns
       where channel = 'whatsapp'
         and status in ('scheduled', 'sending')
         and (scheduled_at is null or scheduled_at <= now())
       limit 20`,
    );
    const whatsapp = [];
    for (const row of whatsappAccounts) {
      whatsapp.push({
        accountId: row.account_id,
        ...(await processWhatsAppCampaignQueue({ accountId: row.account_id, limit: 20 })),
      });
    }
    const payload = { reclaimed, results, whatsapp, holderId: lease.holderId };
    await releaseWorkerLease({
      leaseName: "communications_dispatch",
      holderId: lease.holderId,
      result: {
        accepted: results.length,
        whatsapp: whatsapp.length,
        at: new Date().toISOString(),
      },
    });
    return NextResponse.json(payload);
  } catch (error) {
    await releaseWorkerLease({
      leaseName: "communications_dispatch",
      holderId: lease.holderId,
      result: { error: error instanceof Error ? error.message : "dispatch_failed" },
    });
    throw error;
  }
}

/** Vercel Cron uses GET — require Authorization: Bearer COMM_DISPATCH_SECRET or query secret. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || null;
  const querySecret = url.searchParams.get("secret");
  const headerSecret = request.headers.get("x-sambhal-webhook-secret");
  const provided = headerSecret || bearer || querySecret;
  const expected =
    process.env.COMM_DISPATCH_SECRET?.trim() || process.env.CRON_SECRET?.trim() || "";
  if (!webhookSecretMatches(expected, provided)) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }
  const fake = new Request(request.url, {
    method: "POST",
    headers: {
      "x-sambhal-webhook-secret": expected,
      authorization: `Bearer ${expected}`,
    },
  });
  return POST(fake);
}
