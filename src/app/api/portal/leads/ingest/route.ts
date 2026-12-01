import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ingestPortalLead } from "@/lib/integrations/portals/lead-ingest";
import {
  rateLimitWebhook,
  verifyPortalIngestSecret,
} from "@/lib/integrations/portals/webhook-auth";
import { isPortalCode } from "@/lib/integrations/portals/types";
import { getApiDealerContext } from "@/lib/session";

/**
 * Authorized email/API lead ingestion fallbacks when portals lack webhooks.
 *
 * Auth options:
 * 1) Dealer session (account_id from session — never client-supplied tenant)
 * 2) Shared portal ingest secret (x-sambhal-portal-secret) + account slug/id headers
 *
 * Body: { portal_code, channel: 'email'|'api', payload: {...} }
 */
export async function POST(request: Request) {
  const { clientIp } = await import("@/lib/security/rate-limit");
  const ip = clientIp(request);
  const limited = rateLimitWebhook(`portal-lead-ingest:${ip}`, 60, 60_000);
  if (!limited.ok) {
    const retryAfterSec = Math.max(1, Math.ceil((limited.retryAfterMs || 1000) / 1000));
    return NextResponse.json(
      { error: "rate_limited", retry_after_sec: retryAfterSec },
      { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const portalCode = String(body.portal_code || "");
  if (!isPortalCode(portalCode)) {
    return NextResponse.json({ error: "invalid portal_code" }, { status: 400 });
  }

  const channelRaw = String(body.channel || "api");
  const channel = channelRaw === "email" ? "email" : "api";
  const payload =
    body.payload && typeof body.payload === "object"
      ? (body.payload as Record<string, unknown>)
      : body;

  let accountIdHint: string | null = null;
  let accountSlugHint: string | null = null;
  let authMode: "session" | "secret" | "demo" = "demo";

  const sessionCtx = await getApiDealerContext();
  if (sessionCtx.ok) {
    accountIdHint = sessionCtx.account.id;
    authMode = "session";
  } else {
    const auth = verifyPortalIngestSecret(request);
    if (!auth.ok) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    authMode = auth.demo ? "demo" : "secret";
    // Secret path: resolve tenant via slug header/body — never trust alone without secret.
    accountIdHint =
      typeof body.account_id === "string" && /^[0-9a-f-]{36}$/i.test(body.account_id)
        ? body.account_id
        : null;
    accountSlugHint =
      typeof body.account_slug === "string" ? body.account_slug.toLowerCase() : null;
    if (!accountIdHint && !accountSlugHint) {
      return NextResponse.json(
        { error: "account_id or account_slug required for secret ingest" },
        { status: 400 },
      );
    }
  }

  const result = await ingestPortalLead({
    portalCode,
    payload,
    headers: { auth_mode: authMode },
    accountIdHint,
    accountSlugHint,
    channel,
  });

  if (!result.ok) {
    const status =
      result.error === "account_unresolved" || result.error === "account_ambiguous"
        ? 422
        : 400;
    return NextResponse.json(result, { status });
  }

  revalidatePath("/portal/leads");
  return NextResponse.json({
    ok: true,
    duplicate: result.duplicate,
    lead_id: result.leadId,
    event_id: result.eventId,
    account_id: result.accountId,
    channel: result.channel,
    auth_mode: authMode,
  });
}
