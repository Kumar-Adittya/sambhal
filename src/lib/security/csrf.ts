/**
 * CSRF defense for cookie-authenticated mutating API requests.
 *
 * Approach: Origin / Referer allowlist (same-site app). Complements SameSite=Lax
 * session cookies. Webhooks and other signature-authenticated endpoints are exempt.
 *
 * Synchronizer tokens are optional additive hardening for future SPA splits;
 * same-origin Next.js portal fetches send Origin automatically.
 */

export type CsrfCheck =
  | { ok: true }
  | { ok: false; reason: string };

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Paths that use independent auth (signatures / public forms) — skip Origin CSRF. */
export function isCsrfExemptPath(pathname: string): boolean {
  if (pathname.startsWith("/api/webhooks/")) return true;
  if (pathname === "/api/billing/webhook") return true;
  if (pathname === "/api/health") return true;
  // Public auth + registration (no session cookie CSRF surface for login itself)
  if (pathname === "/api/auth/login") return true;
  if (pathname === "/api/auth/password-reset") return true;
  if (pathname === "/api/auth/password-reset/confirm") return true;
  if (pathname === "/api/register") return true;
  if (pathname === "/api/demo/ensure-pilot") return true;
  // Public microsite enquiry / analytics — tenant via slug only
  if (pathname === "/api/cta") return true;
  if (pathname === "/api/leads") return true; // POST public; GET still needs session (auth middleware)
  // Dual-auth portal ingest (session OR shared secret)
  if (pathname === "/api/portal/leads/ingest") return true;
  if (pathname === "/api/ads/oauth/callback") return true;
  return false;
}

export function isMutatingMethod(method: string) {
  return MUTATING.has(method.toUpperCase());
}

function parseOriginHost(value: string | null): string | null {
  if (!value) return null;
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Allowed hosts: request Host, APP_ORIGIN / NEXT_PUBLIC_APP_URL, CSRF_ALLOWED_ORIGINS.
 */
export function allowedHosts(request: Request): Set<string> {
  const hosts = new Set<string>();
  const host = request.headers.get("host");
  if (host) hosts.add(host.toLowerCase().split(",")[0].trim());

  for (const envName of ["APP_ORIGIN", "NEXT_PUBLIC_APP_URL", "CSRF_ALLOWED_ORIGINS"]) {
    const raw = process.env[envName];
    if (!raw) continue;
    for (const part of raw.split(",")) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      try {
        hosts.add(new URL(trimmed).host.toLowerCase());
      } catch {
        // allow bare host
        if (/^[a-z0-9.-]+(?::\d+)?$/i.test(trimmed)) {
          hosts.add(trimmed.toLowerCase());
        }
      }
    }
  }
  return hosts;
}

export function checkCsrf(request: Request, pathname: string): CsrfCheck {
  if (!isMutatingMethod(request.method)) return { ok: true };
  if (isCsrfExemptPath(pathname)) return { ok: true };

  // Custom header present on same-origin XHR/fetch (not on simple form CSRF from other origins)
  const requestedWith = request.headers.get("x-requested-with");
  if (requestedWith && requestedWith.toLowerCase() === "sambhal") {
    return { ok: true };
  }

  const allow = allowedHosts(request);
  const originHost = parseOriginHost(request.headers.get("origin"));
  if (originHost) {
    if (allow.has(originHost)) return { ok: true };
    return { ok: false, reason: "origin_mismatch" };
  }

  const refererHost = parseOriginHost(request.headers.get("referer"));
  if (refererHost) {
    if (allow.has(refererHost)) return { ok: true };
    return { ok: false, reason: "referer_mismatch" };
  }

  // No Origin/Referer on a mutating cookie-auth request — reject in production;
  // allow in development for curl/scripts with explicit bypass header.
  if (process.env.NODE_ENV !== "production") {
    if (request.headers.get("x-sambhal-csrf") === "test") return { ok: true };
    // Dev: allow same-host tooling without Origin (tsx verify scripts)
    if (request.headers.get("cookie")?.includes("sambhal_session=")) {
      return { ok: true };
    }
  }

  return { ok: false, reason: "missing_origin" };
}
