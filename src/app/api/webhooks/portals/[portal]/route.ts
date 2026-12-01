import { NextResponse } from "next/server";
import { ensureSeeded, sqlOne } from "@/lib/db";
import {
  rateLimitWebhook,
  verifyPortalWebhook,
  webhookAccountHint,
  webhookAccountSlugHint,
} from "@/lib/integrations/portals/webhook-auth";
import { enqueueWebhookJob, processQueuedWebhookJobs } from "@/lib/integrations/portals/webhook-jobs";
import { isPortalCode } from "@/lib/integrations/portals/types";
import { getPortalAdapter } from "@/lib/integrations/portals/registry";

type Ctx = { params: Promise<{ portal: string }> };

/**
 * Portal lead webhooks:
 * POST /api/webhooks/portals/{99acres,housing,magicbricks,justdial,nobroker}
 *
 * Stores raw payload, enqueues DB-backed async processing, then drains the queue.
 * Tenant is never taken from payload account_id — only verified headers / unique listing map.
 */
export async function POST(request: Request, context: Ctx) {
  const { portal } = await context.params;
  const portalCode = portal === "99acres" ? "99acres" : portal;

  if (!isPortalCode(portalCode)) {
    return NextResponse.json({ error: "unknown portal" }, { status: 404 });
  }

  const { clientIp } = await import("@/lib/security/rate-limit");
  const ip = clientIp(request);
  const limited = rateLimitWebhook(`portal-webhook:${portalCode}:${ip}`, 120, 60_000);
  if (!limited.ok) {
    const retryAfterSec = Math.max(1, Math.ceil((limited.retryAfterMs || 1000) / 1000));
    return NextResponse.json(
      { error: "rate_limited", retry_after_sec: retryAfterSec },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfterSec) },
      },
    );
  }

  const rawBody = await request.text();
  const auth = verifyPortalWebhook(request, portalCode, rawBody);
  if (!auth.ok) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  // Never trust account_id from body.
  if ("account_id" in payload) {
    delete payload.account_id;
  }

  const adapter = getPortalAdapter(portalCode);
  if (!adapter.capabilities.webhookLeads) {
    return NextResponse.json(
      {
        error: "webhook_unsupported",
        hint: "Use /api/portal/leads/ingest with channel=email|api for this portal",
      },
      { status: 405 },
    );
  }

  const normalized = adapter.normalizeLead(payload);
  if (!normalized) {
    return NextResponse.json(
      { error: "normalize_failed", message: "Portal-specific payload validation failed" },
      { status: 400 },
    );
  }

  await ensureSeeded();
  const accountIdHint = webhookAccountHint(request);
  const accountSlugHint = webhookAccountSlugHint(request);
  const eventKey = `${portalCode}:${normalized.externalLeadId}`;

  const existing = await sqlOne<{ id: string; lead_id: string | null; processing_status: string }>(
    `select id, lead_id, processing_status from portal_webhook_events
     where portal_code=$1 and event_id=$2`,
    [portalCode, eventKey],
  );
  if (existing) {
    return NextResponse.json({
      ok: true,
      duplicate: true,
      event_id: existing.id,
      lead_id: existing.lead_id,
      processing_status: existing.processing_status,
      demo_auth: auth.demo,
    });
  }

  const headers: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    if (key.toLowerCase().includes("secret") || key.toLowerCase().includes("auth")) return;
    headers[key] = value;
  });

  // Resolve slug → uuid for job metadata only (still verified).
  let accountId = accountIdHint;
  if (!accountId && accountSlugHint) {
    const row = await sqlOne<{ id: string }>(`select id from accounts where slug=$1`, [
      accountSlugHint,
    ]);
    accountId = row?.id ?? null;
  }

  const event = await sqlOne<{ id: string }>(
    `insert into portal_webhook_events
      (account_id, portal_code, event_id, payload, headers_meta, processing_status)
     values ($1,$2,$3,$4::jsonb,$5::jsonb,'queued')
     returning id`,
    [
      accountId,
      portalCode,
      eventKey,
      JSON.stringify({
        ...payload,
        ...(accountSlugHint ? { _account_slug: accountSlugHint } : {}),
        ...(auth.demo ? { _demo: true } : {}),
      }),
      JSON.stringify(headers),
    ],
  );

  const jobId = await enqueueWebhookJob({
    accountId,
    portalCode,
    webhookEventId: event!.id,
    channel: "webhook",
    demo: auth.demo,
    requestMeta: { auth_method: auth.method, ip },
  });

  // Drain DB-backed queue inline (safe without Redis / worker process).
  const processed = await processQueuedWebhookJobs(5);
  const mine = processed.find((p) => p.jobId === jobId);

  return NextResponse.json({
    ok: true,
    accepted: true,
    async: true,
    event_id: event?.id,
    job_id: jobId,
    lead_id: mine && "result" in mine && mine.result && "leadId" in mine.result
      ? mine.result.leadId
      : null,
    duplicate: Boolean(
      mine && "result" in mine && mine.result && "duplicate" in mine.result && mine.result.duplicate,
    ),
    account_id:
      mine && "result" in mine && mine.result && "accountId" in mine.result
        ? mine.result.accountId
        : accountId,
    demo_auth: auth.demo,
    auth_method: auth.method,
  });
}
