import { NextResponse } from "next/server";
import {
  ensurePilotTenant,
  getPilotAccount,
  PILOT_SLUG,
  resolvePilotEmail,
  resolvePilotPassword,
} from "@/lib/demo/pilot-tenant";
import {
  isDemoBootstrapAllowed,
  isProductionLikeHost,
} from "@/lib/security/demo-bootstrap";
import { logError, logInfo } from "@/lib/observability/logger";

export const dynamic = "force-dynamic";
/** Pilot seed can take a while on cold serverless + empty DB. */
export const maxDuration = 60;

/**
 * Idempotent setup for the Demo Realty pilot tenant.
 * Production-like hosts require DEMO_PILOT_SETUP_SECRET and ALLOW_DEMO_SEED=1.
 * Never returns the pilot password on production-like hosts.
 * Credentials must be set via BOOTSTRAP_PILOT_* / PILOT_* env vars.
 */
export async function POST(request: Request) {
  if (!isDemoBootstrapAllowed()) {
    return NextResponse.json(
      {
        error: "demo_seed_blocked",
        message: "Set ALLOW_DEMO_SEED=1 and DEMO_PILOT_SETUP_SECRET to enable pilot setup on this host.",
      },
      { status: 403 },
    );
  }

  const secret = process.env.DEMO_PILOT_SETUP_SECRET?.trim();
  if (isProductionLikeHost()) {
    if (!secret) {
      return NextResponse.json(
        { error: "demo_pilot_secret_required" },
        { status: 403 },
      );
    }
  }
  if (secret) {
    const provided =
      request.headers.get("x-demo-pilot-secret")?.trim() ||
      new URL(request.url).searchParams.get("secret")?.trim() ||
      "";
    if (provided !== secret) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
  }

  const email = resolvePilotEmail();
  const password = resolvePilotPassword();
  if (!email || !password) {
    return NextResponse.json(
      {
        error: "pilot_credentials_missing_in_env",
        message:
          "Set BOOTSTRAP_PILOT_EMAIL (or PILOT_EMAIL) and BOOTSTRAP_PILOT_PASSWORD (or PILOT_PASSWORD).",
      },
      { status: 400 },
    );
  }

  try {
    const existing = await getPilotAccount();
    const result = await ensurePilotTenant({
      reset: false,
      email,
      password,
    });
    if (!result.ok) {
      return NextResponse.json(result, { status: 500 });
    }
    logInfo("demo.ensure_pilot_api", {
      created: result.created,
      existed: Boolean(existing),
      account_id: result.account.id,
    });
    const body: Record<string, unknown> = {
      ok: true,
      created: result.created,
      slug: PILOT_SLUG,
      email,
      microsite_path: `/site/${PILOT_SLUG}`,
      login_path: "/login",
      counts: result.counts,
    };
    // Password only returned on local/dev hosts — never on staging/production-like.
    if (!isProductionLikeHost()) {
      body.password = password;
    }
    return NextResponse.json(body);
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
    email: isProductionLikeHost() ? undefined : resolvePilotEmail() || undefined,
  });
}
