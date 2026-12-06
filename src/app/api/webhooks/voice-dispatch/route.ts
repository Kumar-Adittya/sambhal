import { NextResponse } from "next/server";
import { webhookSecretMatches } from "@/lib/communications/meta-signature";
import { ensureSeeded } from "@/lib/db";
import { dispatchVoiceCampaignBatch } from "@/lib/voice/engine";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Separate lease from message dispatch so WA/SMS/email stay untouched.
 * Auth: COMM_DISPATCH_SECRET or CRON_SECRET or VOICE_DISPATCH_SECRET.
 */
export async function POST(request: Request) {
  await ensureSeeded();
  const provided =
    request.headers.get("x-sambhal-webhook-secret") ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    null;
  const expected =
    process.env.VOICE_DISPATCH_SECRET?.trim() ||
    process.env.COMM_DISPATCH_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    "";
  if (!webhookSecretMatches(expected, provided)) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }

  const result = await dispatchVoiceCampaignBatch(25);
  return NextResponse.json({ ok: true, ...result });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const secret = url.searchParams.get("secret");
  const expected =
    process.env.VOICE_DISPATCH_SECRET?.trim() ||
    process.env.COMM_DISPATCH_SECRET?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    "";
  if (!webhookSecretMatches(expected, secret)) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }
  const result = await dispatchVoiceCampaignBatch(25);
  return NextResponse.json({ ok: true, ...result });
}
