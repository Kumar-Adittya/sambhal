import { NextResponse } from "next/server";
import { ensureSeeded } from "@/lib/db";
import { completeOAuthCallback, oauthRedirectUri } from "@/lib/ads/oauth";
import { discoverMetaAssets } from "@/lib/ads/discover";
import { writeMetaAudit } from "@/lib/ads/audit";

export const runtime = "nodejs";

function adsRedirect(path: string, params: Record<string, string>) {
  const url = new URL(path, "http://local.invalid");
  for (const [k, v] of Object.entries(params)) {
    if (v) url.searchParams.set(k, v);
  }
  // Relative redirect for same-origin portal
  return `${url.pathname}${url.search}`;
}

/**
 * Meta OAuth redirect target. Exchanges code server-side; never exposes tokens to the browser.
 */
export async function GET(request: Request) {
  await ensureSeeded();
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  const errorReason = url.searchParams.get("error_reason");
  const errorDescription = url.searchParams.get("error_description");

  const origin = url.origin;
  const redirectUri = oauthRedirectUri(origin);

  if (error) {
    // Cancellation / denial from Meta dialog
    const dest = adsRedirect("/portal/ads", {
      meta_oauth: "denied",
      reason: errorReason || error,
      detail: errorDescription || "",
    });
    return NextResponse.redirect(new URL(dest, origin));
  }

  if (!code || !state) {
    const dest = adsRedirect("/portal/ads", {
      meta_oauth: "failed",
      reason: "missing_code_or_state",
    });
    return NextResponse.redirect(new URL(dest, origin));
  }

  const result = await completeOAuthCallback({
    code,
    state,
    redirectUri,
  });

  if (!result.ok) {
    if (result.accountId) {
      await writeMetaAudit({
        accountId: result.accountId,
        action: "oauth_callback_failed",
        detail: { error: result.error },
      });
    }
    const dest = adsRedirect(result.redirectPath || "/portal/ads", {
      meta_oauth: "failed",
      reason: result.error,
    });
    return NextResponse.redirect(new URL(dest, origin));
  }

  // Best-effort asset discovery after successful auth (does not invent assets)
  try {
    await discoverMetaAssets(result.accountId);
  } catch {
    /* discovery failures are non-fatal; dealer can refresh */
  }

  const dest = adsRedirect(result.redirectPath || "/portal/ads", {
    meta_oauth: "connected",
    status: result.connectionStatus,
    missing: result.missingScopes?.length ? String(result.missingScopes.length) : "0",
  });
  return NextResponse.redirect(new URL(dest, origin));
}
