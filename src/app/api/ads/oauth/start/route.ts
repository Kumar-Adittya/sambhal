import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { requireFeature } from "@/lib/billing/feature-governance";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { clientIp } from "@/lib/security/rate-limit";
import {
  buildAuthorizationUrl,
  createOAuthState,
  metaOAuthConfigured,
  oauthRedirectUri,
} from "@/lib/ads/oauth";
import { writeMetaAudit } from "@/lib/ads/audit";

export const runtime = "nodejs";

/**
 * Start Meta OAuth (Facebook Login / Login for Business).
 * Returns authorize URL — never returns tokens.
 */
export async function POST(request: Request) {
  await ensureSeeded();
  const limited = enforceRateLimit(request, "dealer_api", `meta-oauth:${clientIp(request)}`);
  if (limited) return limited;

  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const { account, user } = ctx;

  // Super Admin may inspect tenants but must not initiate OAuth into a dealer tenant by accident
  // unless they are operating as that dealer session account.
  if (user.role === "super_admin" && account.slug === "sambhal-admin") {
    return NextResponse.json(
      {
        error: "super_admin_tenant_required",
        message: "Switch into a dealer account before connecting Meta.",
      },
      { status: 403 },
    );
  }

  const gate = await requireFeature(account.id, "ad_manager");
  if (!gate.allowed) {
    return NextResponse.json(gate, { status: 402 });
  }

  if (!metaOAuthConfigured()) {
    return NextResponse.json(
      {
        error: "meta_app_not_configured",
        message:
          "META_APP_ID and META_APP_SECRET are required for live Meta OAuth. Demo lead ingest remains available separately.",
      },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    redirect_path?: string;
  };
  const origin = new URL(request.url).origin;
  const redirectUri = oauthRedirectUri(origin);
  if (!redirectUri) {
    return NextResponse.json({ error: "redirect_uri_unconfigured" }, { status: 500 });
  }

  const { state } = await createOAuthState({
    accountId: account.id,
    actorUserId: user.id,
    redirectPath: body.redirect_path || "/portal/ads",
  });

  const auth = buildAuthorizationUrl({ state, redirectUri });
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: 503 });
  }

  await writeMetaAudit({
    accountId: account.id,
    actorUserId: user.id,
    action: "oauth_start",
    detail: { redirect_uri_host: new URL(redirectUri).host },
  });

  return NextResponse.json({
    ok: true,
    authorizeUrl: auth.url,
    // state is not echoed; browser only follows authorizeUrl
  });
}
