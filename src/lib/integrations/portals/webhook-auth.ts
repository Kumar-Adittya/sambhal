import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const hits = new Map<string, { count: number; resetAt: number }>();

function safeEqual(a: string, b: string) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function verifyPortalWebhook(
  request: Request,
  portalCode: string,
  rawBody?: string,
) {
  const secret =
    process.env.PORTAL_WEBHOOK_SECRET?.trim() ||
    process.env.N8N_WEBHOOK_SECRET?.trim() ||
    "";

  // Demo / local: allow unsigned when no secret configured
  if (!secret) return { ok: true as const, demo: true, method: "demo" as const };

  const header =
    request.headers.get("x-sambhal-portal-secret") ||
    request.headers.get("x-webhook-secret") ||
    "";
  if (header && safeEqual(header, secret)) {
    return { ok: true as const, demo: false, method: "shared_secret" as const };
  }

  const signature =
    request.headers.get("x-sambhal-signature") ||
    request.headers.get("x-hub-signature-256") ||
    request.headers.get("x-signature") ||
    "";

  if (signature && rawBody) {
    const digest = createHmac("sha256", secret).update(rawBody).digest("hex");
    const candidates = [
      digest,
      `sha256=${digest}`,
      createHash("sha256").update(`${secret}.${rawBody}`).digest("hex"),
    ];
    if (candidates.some((c) => safeEqual(signature.trim(), c))) {
      return { ok: true as const, demo: false, method: "hmac" as const, portalCode };
    }
  }

  // Backward-compatible: treat plain signature header equal to secret
  if (signature && safeEqual(signature, secret)) {
    return { ok: true as const, demo: false, method: "shared_secret" as const };
  }

  return { ok: false as const, demo: false, portalCode };
}

/** Shared secret auth for authorized email/API lead fallbacks. */
export function verifyPortalIngestSecret(request: Request, rawBody?: string) {
  return verifyPortalWebhook(request, "ingest", rawBody);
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
