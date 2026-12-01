import {
  clientIp,
  rateLimitNamed,
  rateLimitResponse,
  type RateLimitName,
} from "@/lib/security/rate-limit";
import { logWarn } from "@/lib/observability/logger";

/**
 * Apply a named rate-limit policy. Returns a 429 Response or null when allowed.
 */
export function enforceRateLimit(
  request: Request,
  name: RateLimitName,
  extraKey = "",
  requestId?: string,
) {
  const ip = clientIp(request);
  const key = `${ip}:${extraKey}`;
  const result = rateLimitNamed(name, key);
  if (result.ok) return null;
  logWarn("rate_limit.blocked", {
    policy: name,
    ip,
    extraKey: extraKey || null,
    request_id: requestId ?? null,
    retry_after_sec: result.retryAfterSec,
  });
  return rateLimitResponse(result);
}
