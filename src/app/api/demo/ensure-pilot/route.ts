import { NextResponse } from "next/server";
import { ensurePilotTenant, getPilotAccount, PILOT_EMAIL, PILOT_PASSWORD, PILOT_SLUG } from "@/lib/demo/pilot-tenant";
import { logError, logInfo } from "@/lib/observability/logger";

export const dynamic = "force-dynamic";
/** Pilot seed can take a while on cold serverless + empty DB. */
export const maxDuration = 60;

/**
 * Idempotent setup for the Demo Realty pilot tenant on production/staging.
 * Safe to call repeatedly — creates only when slug=demo-realty is missing.
 */
export async function POST(request: Request) {
  const secret = process.env.DEMO_PILOT_SETUP_SECRET?.trim();
  if (secret) {
    const provided =
      request.headers.get("x-demo-pilot-secret")?.trim() ||
      new URL(request.url).searchParams.get("secret")?.trim() ||
      "";
    if (provided !== secret) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  }

  try {
    const existing = await getPilotAccount();
    const result = await ensurePilotTenant({ reset: false });
    if (!result.ok) {
      return NextResponse.json(result, { status: 500 });
    }
    logInfo("demo.ensure_pilot_api", {
      created: result.created,
      existed: Boolean(existing),
      account_id: result.account.id,
    });
    return NextResponse.json({
      ok: true,
      created: result.created,
      slug: PILOT_SLUG,
      email: PILOT_EMAIL,
      password: PILOT_PASSWORD,
      microsite_path: `/site/${PILOT_SLUG}`,
      login_path: "/login",
      counts: result.counts,
    });
  } catch (error) {
    logError("demo.ensure_pilot_failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { error: "pilot_setup_failed", message: error instanceof Error ? error.message : "unknown" },
      { status: 500 },
    );
  }
}

export async function GET() {
  const existing = await getPilotAccount();
  return NextResponse.json({
    ok: true,
    exists: Boolean(existing),
    slug: PILOT_SLUG,
    email: PILOT_EMAIL,
  });
}
