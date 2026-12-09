import { NextResponse } from "next/server";
import { webhookSecretMatches } from "@/lib/communications/meta-signature";
import { ensureSeeded } from "@/lib/db";
import { runLeadArchiveSweep } from "@/lib/leads/archive-loop";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Cron entry for the 90-day lost-lead archive (for hosts that prefer an external
 * scheduler over the in-process loop). Requires CRON_SECRET as a bearer token
 * or x-sambhal-webhook-secret header.
 */
export async function POST(request: Request) {
  await ensureSeeded();
  const provided =
    request.headers.get("x-sambhal-webhook-secret") ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    null;
  const expected = process.env.CRON_SECRET?.trim() || "";
  if (!webhookSecretMatches(expected, provided)) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }
  const result = await runLeadArchiveSweep("cron_endpoint");
  return NextResponse.json({ ok: true, ...result });
}

export const GET = POST;
