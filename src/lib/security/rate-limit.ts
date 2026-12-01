/**
 * In-memory sliding-window rate limiter.
 *
 * LIMITATION: counters are per process. Multi-instance / serverless production
 * needs a shared store (Redis/Upstash) or edge WAF — document in
 * docs/PRODUCTION_MONITORING.md. This implementation is intentional for
 * single-instance and local Postgres deployments without new infrastructure.
 */

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export type RateLimitResult =
  | { ok: true; remaining: number; limit: number; resetAt: number }
  | {
      ok: false;
      remaining: 0;
      limit: number;
      resetAt: number;
      retryAfterSec: number;
    };

export type RateLimitPolicy = {
  limit: number;
  windowMs: number;
};

/** Configurable policies — override via env RATE_LIMIT_<NAME>_LIMIT / _WINDOW_MS */
export const RATE_LIMIT_POLICIES = {
  login: { limit: 20, windowMs: 60_000 },
  register: { limit: 10, windowMs: 60_000 },
  password_reset: { limit: 5, windowMs: 60_000 },
  public_enquiry: { limit: 30, windowMs: 60_000 },
  public_microsite: { limit: 120, windowMs: 60_000 },
  csv_import: { limit: 10, windowMs: 60_000 },
  dealer_api: { limit: 300, windowMs: 60_000 },
  admin_api: { limit: 240, windowMs: 60_000 },
  webhook: { limit: 120, windowMs: 60_000 },
} as const satisfies Record<string, RateLimitPolicy>;

export type RateLimitName = keyof typeof RATE_LIMIT_POLICIES;

function envPolicy(name: RateLimitName): RateLimitPolicy {
  const base = RATE_LIMIT_POLICIES[name];
  const limitRaw = process.env[`RATE_LIMIT_${name.toUpperCase()}_LIMIT`];
  const windowRaw = process.env[`RATE_LIMIT_${name.toUpperCase()}_WINDOW_MS`];
  return {
    limit: limitRaw ? Math.max(1, Number(limitRaw)) : base.limit,
    windowMs: windowRaw ? Math.max(1000, Number(windowRaw)) : base.windowMs,
  };
}

export function rateLimit(key: string, policy: RateLimitPolicy): RateLimitResult {
  const now = Date.now();
  const row = buckets.get(key);
  if (!row || row.resetAt < now) {
    const resetAt = now + policy.windowMs;
    buckets.set(key, { count: 1, resetAt });
    return { ok: true, remaining: policy.limit - 1, limit: policy.limit, resetAt };
  }
  if (row.count >= policy.limit) {
    return {
      ok: false,
      remaining: 0,
      limit: policy.limit,
      resetAt: row.resetAt,
      retryAfterSec: Math.max(1, Math.ceil((row.resetAt - now) / 1000)),
    };
  }
  row.count += 1;
  return {
    ok: true,
    remaining: policy.limit - row.count,
    limit: policy.limit,
    resetAt: row.resetAt,
  };
}

export function rateLimitNamed(name: RateLimitName, keySuffix: string) {
  const policy = envPolicy(name);
  return rateLimit(`${name}:${keySuffix}`, policy);
}

/**
 * Client IP for rate limiting. Only trusts X-Forwarded-For / X-Real-IP when
 * TRUST_PROXY=true (or behind known platform). Otherwise uses the first
 * forwarded hop only when trust is enabled; never invents identity from body.
 */
export function clientIp(request: Request): string {
  const trust =
    process.env.TRUST_PROXY === "true" ||
    process.env.VERCEL === "1" ||
    Boolean(process.env.FLY_APP_NAME);

  if (trust) {
    const xff = request.headers.get("x-forwarded-for");
    if (xff) {
      const first = xff.split(",")[0]?.trim();
      if (first) return first.slice(0, 64);
    }
    const real = request.headers.get("x-real-ip")?.trim();
    if (real) return real.slice(0, 64);
  }

  return "unknown";
}

export function rateLimitResponse(result: Extract<RateLimitResult, { ok: false }>) {
  return Response.json(
    {
      error: "rate_limited",
      retry_after_sec: result.retryAfterSec,
      limit: result.limit,
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfterSec),
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": "0",
        "X-RateLimit-Reset": String(Math.floor(result.resetAt / 1000)),
      },
    },
  );
}

/** Test helper — clear buckets between cases. */
export function resetRateLimitBuckets() {
  buckets.clear();
}

/** Bridge for existing portal webhook helper callers. */
export function rateLimitWebhookCompat(key: string, limit = 60, windowMs = 60_000) {
  const result = rateLimit(key, { limit, windowMs: windowMs });
  if (!result.ok) {
    return {
      ok: false as const,
      remaining: 0,
      retryAfterMs: result.retryAfterSec * 1000,
    };
  }
  return { ok: true as const, remaining: result.remaining };
}
