import { NextResponse } from "next/server";
import { ensureSeeded, sql } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  getVoiceCertificationReport,
  recordCertificationEvidence,
  runPhase2ExotelHealthAndRecord,
} from "@/lib/voice/certification";
import { auditPhase2StagingConfig } from "@/lib/voice/staging-readiness";

export async function GET(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  if (ctx.user.role !== "super_admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  if (url.searchParams.get("config_audit") === "1") {
    return NextResponse.json(auditPhase2StagingConfig());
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
    await sql(
      `update voice_provider_credentials set status = 'suspended', updated_at = now()
       where account_id = $1 and provider_id = $2`,
      [String(body?.account_id || ""), String(body?.provider_id || "")],
    );
    return NextResponse.json({ ok: true });
  }

  if (action === "pause_campaign") {
    await sql(`update voice_campaigns set status = 'PAUSED', updated_at = now() where id = $1`, [
      String(body?.campaign_id || ""),
    ]);
    return NextResponse.json({ ok: true });
  }

  if (action === "config_audit") {
    return NextResponse.json(auditPhase2StagingConfig());
  }

  if (action === "run_exotel_health") {
    const host =
      request.headers.get("x-forwarded-host") ||
      request.headers.get("host") ||
      process.env.VERCEL_URL ||
      "local";
    const result = await runPhase2ExotelHealthAndRecord({
      recordedBy: ctx.user.id,
      host,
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
        note: "Does not imply provider sandbox or staging live",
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
