import { NextResponse } from "next/server";
import { ensureSeeded, sql } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  checkExotelConnectivity,
  getVoiceCertificationReport,
  recordCertificationEvidence,
} from "@/lib/voice/certification";
import { exotelEnvCredentials, hasExotelEnvCredentials } from "@/lib/voice/env";
import { decryptPortalCredentials } from "@/lib/integrations/portals/crypto";

export async function GET() {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  if (ctx.user.role !== "super_admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const report = await getVoiceCertificationReport(ctx.account?.id);
  return NextResponse.json(report);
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

  if (action === "run_exotel_health") {
    let creds = exotelEnvCredentials();
    const row = await sql<{ secret_encrypted: string | null; public_config: Record<string, unknown> }>(
      `select secret_encrypted, public_config from voice_provider_credentials
       where provider_id = 'exotel' and status in ('configured','verified')
       order by updated_at desc limit 1`,
    );
    if (row[0]?.secret_encrypted) {
      const secrets = decryptPortalCredentials(row[0].secret_encrypted) || {};
      creds = { ...creds, ...((row[0].public_config || {}) as typeof creds), ...secrets };
    }
    const result = await checkExotelConnectivity(creds);
    await recordCertificationEvidence({
      evidenceKey: "exotel_provider_health",
      category: "provider_health",
      status: result.ok ? "PROVIDER_SANDBOX_VERIFIED" : "BLOCKED",
      title: result.ok ? "Exotel account health OK" : "Exotel health failed",
      detail: {
        ok: result.ok,
        error: result.error || null,
        http_attempted: result.httpAttempted,
        env_creds_present: hasExotelEnvCredentials(),
        // never store secrets
      },
      simulated: result.simulated,
      providerId: "exotel",
      recordedBy: ctx.user.id,
    });
    return NextResponse.json(result);
  }

  if (action === "record_automated_suite") {
    await recordCertificationEvidence({
      evidenceKey: "automated_voice_suite",
      category: "automated_test",
      status: "AUTOMATED_TESTED",
      title: "Automated voice certification suite",
      detail: {
        command: "npm run test:voice:cert",
        note: "Recorded by operator/admin after green local run — does not imply provider sandbox",
      },
      simulated: true,
      recordedBy: ctx.user.id,
    });
    return NextResponse.json({ ok: true });
  }

  if (action === "record_operator_note") {
    await recordCertificationEvidence({
      evidenceKey: `operator_note_${Date.now()}`,
      category: "operator_note",
      status: String(body?.status || "BLOCKED"),
      title: String(body?.title || "Operator note"),
      detail: { note: String(body?.note || "").slice(0, 2000) },
      simulated: Boolean(body?.simulated ?? true),
      providerId: body?.provider_id ? String(body.provider_id) : null,
      recordedBy: ctx.user.id,
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "unknown_action" }, { status: 400 });
}
