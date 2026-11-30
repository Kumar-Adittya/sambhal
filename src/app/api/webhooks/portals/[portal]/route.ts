import { NextResponse } from "next/server";
import { ingestPortalLead } from "@/lib/integrations/portals/lead-ingest";
import {
  rateLimitWebhook,
  verifyPortalWebhook,
  webhookAccountHint,
  webhookAccountSlugHint,
} from "@/lib/integrations/portals/webhook-auth";
import { isPortalCode } from "@/lib/integrations/portals/types";

type Ctx = { params: Promise<{ portal: string }> };

/**
 * Portal lead webhooks:
 * POST /api/webhooks/portals/99acres
 * POST /api/webhooks/portals/housing
 * POST /api/webhooks/portals/magicbricks
 * POST /api/webhooks/portals/justdial
 * POST /api/webhooks/portals/nobroker
 *
 * Auth: x-sambhal-portal-secret (or demo mode when secret unset)
 * Tenant: x-sambhal-account-id (UUID) and/or x-sambhal-account-slug
 */
export async function POST(request: Request, context: Ctx) {
  const { portal } = await context.params;
  const portalCode = portal === "99acres" ? "99acres" : portal;

  if (!isPortalCode(portalCode)) {
    return NextResponse.json({ error: "unknown portal" }, { status: 404 });
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const limited = rateLimitWebhook(`portal-webhook:${portalCode}:${ip}`, 120, 60_000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "rate_limited", retry_after_ms: limited.retryAfterMs },
      { status: 429 },
    );
  }

  const auth = verifyPortalWebhook(request, portalCode);
  if (!auth.ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    if (key.toLowerCase().includes("secret") || key.toLowerCase().includes("auth")) return;
    headers[key] = value;
  });

  const result = await ingestPortalLead({
    portalCode,
    payload,
    headers,
    accountIdHint: webhookAccountHint(request),
    accountSlugHint: webhookAccountSlugHint(request),
    channel: "webhook",
  });

  if (!result.ok) {
    const status =
      result.error === "account_unresolved" || result.error === "account_ambiguous"
        ? 422
        : result.error === "normalize_failed"
          ? 400
          : result.error === "webhook_unsupported"
            ? 405
            : 400;
    return NextResponse.json(result, { status });
  }

  return NextResponse.json({
    ok: true,
    duplicate: result.duplicate,
    lead_id: result.leadId,
    event_id: result.eventId,
    account_id: result.accountId,
    channel: result.channel,
    demo_auth: auth.demo,
  });
}
