import { NextResponse } from "next/server";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { voiceLiveAuthorized, voiceProviderMode } from "@/lib/voice/env";

export async function GET() {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  if (ctx.user.role !== "super_admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const [campaigns, failedCalls, webhooks, usage, leases] = await Promise.all([
    sqlOne<{ total: number; running: number; failed: number }>(
      `select count(*)::int as total,
              count(*) filter (where status = 'RUNNING')::int as running,
              count(*) filter (where status = 'FAILED')::int as failed
       from voice_campaigns`,
    ),
    sql(
      `select id, account_id, campaign_id, status, failure_reason, provider_id, created_at
       from voice_calls
       where status = 'FAILED'
       order by created_at desc
       limit 50`,
    ),
    sql(
      `select provider_id, signature_valid, processed, error, created_at
       from voice_webhook_events
       order by created_at desc
       limit 50`,
    ),
    sqlOne<{ total_paise: number; rows: number }>(
      `select coalesce(sum(total_paise),0)::bigint as total_paise, count(*)::int as rows
       from voice_usage_records`,
    ),
    sqlOne<{ holder_id: string | null; expires_at: string | null; last_result: unknown }>(
      `select holder_id, expires_at, last_result from worker_leases where lease_name = 'voice_dispatch'`,
    ),
  ]);

  return NextResponse.json({
    mode: voiceProviderMode(),
    live_authorized: voiceLiveAuthorized(),
    campaigns: campaigns || { total: 0, running: 0, failed: 0 },
    failed_calls: failedCalls,
    webhooks,
    usage: usage || { total_paise: 0, rows: 0 },
    queue: leases || null,
  });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  if (ctx.user.role !== "super_admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const action = String(body?.action || "");

  if (action === "suspend_tenant_provider") {
    const accountId = String(body?.account_id || "");
    const providerId = String(body?.provider_id || "");
    await sql(
      `update voice_provider_credentials set status = 'suspended', updated_at = now()
       where account_id = $1 and provider_id = $2`,
      [accountId, providerId],
    );
    return NextResponse.json({ ok: true });
  }

  if (action === "pause_campaign") {
    const campaignId = String(body?.campaign_id || "");
    await sql(
      `update voice_campaigns set status = 'PAUSED', updated_at = now() where id = $1`,
      [campaignId],
    );
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
