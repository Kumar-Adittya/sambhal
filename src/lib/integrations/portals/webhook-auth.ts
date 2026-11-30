import { createHash } from "node:crypto";

const hits = new Map<string, { count: number; resetAt: number }>();

export function verifyPortalWebhook(request: Request, portalCode: string) {
  const secret =
    process.env.PORTAL_WEBHOOK_SECRET?.trim() ||
    process.env.N8N_WEBHOOK_SECRET?.trim() ||
    "";

  // Demo / local: allow unsigned when no secret configured
  if (!secret) return { ok: true as const, demo: true };

  const header =
    request.headers.get("x-sambhal-portal-secret") ||
    request.headers.get("x-webhook-secret") ||
    "";
  if (header && header === secret) return { ok: true as const, demo: false };

  const signature = request.headers.get("x-sambhal-signature") || "";
  if (signature && signature === secret) return { ok: true as const, demo: false };

  return { ok: false as const, demo: false, portalCode };
}

/** Shared secret auth for authorized email/API lead fallbacks. */
export function verifyPortalIngestSecret(request: Request) {
  return verifyPortalWebhook(request, "ingest");
}

export function rateLimitWebhook(key: string, limit = 60, windowMs = 60_000) {
  const now = Date.now();
  const row = hits.get(key);
  if (!row || row.resetAt < now) {
    hits.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true as const, remaining: limit - 1 };
  }
  if (row.count >= limit) {
    return { ok: false as const, remaining: 0, retryAfterMs: row.resetAt - now };
  }
  row.count += 1;
  return { ok: true as const, remaining: limit - row.count };
}

export function webhookAccountHint(request: Request): string | null {
  const header =
    request.headers.get("x-sambhal-account-id") ||
    request.headers.get("x-account-id") ||
    "";
  const trimmed = header.trim();
  if (!trimmed) return null;
  if (!/^[0-9a-f-]{36}$/i.test(trimmed)) return null;
  return trimmed;
}

export function webhookAccountSlugHint(request: Request): string | null {
  const header =
    request.headers.get("x-sambhal-account-slug") ||
    request.headers.get("x-account-slug") ||
    "";
  const trimmed = header.trim().toLowerCase();
  if (!trimmed || trimmed.length > 80) return null;
  if (!/^[a-z0-9-]+$/.test(trimmed)) return null;
  return trimmed;
}

export function fingerprintPayload(payload: unknown) {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 24);
}
