import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { checkCsrf } from "@/lib/security/csrf";

const AUTH_COOKIE = "sambhal_session";

function correlationId(request: NextRequest) {
  const existing = request.headers.get("x-request-id") || request.headers.get("x-correlation-id");
  if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
  return crypto.randomUUID();
}

/**
 * Public (or dual-auth) API routes that may be called without a session cookie.
 * Method-aware: e.g. POST /api/leads is public; GET /api/leads requires auth.
 */
function isPublicApi(pathname: string, method: string): boolean {
  const m = method.toUpperCase();
  if (pathname === "/api/health" && m === "GET") return true;
  if (pathname === "/api/auth/login" && m === "POST") return true;
  if (pathname === "/api/auth/password-reset" && m === "POST") return true;
  if (pathname === "/api/auth/password-reset/confirm" && m === "POST") return true;
  if (pathname === "/api/auth/me" && m === "GET") return true;
  if (pathname === "/api/auth/logout" && (m === "POST" || m === "GET")) return true;
  if (pathname === "/api/register" && (m === "GET" || m === "POST")) return true;
  if (pathname === "/api/cta" && m === "POST") return true;
  if (pathname === "/api/leads" && m === "POST") return true;
  if (pathname === "/api/demo-requests" && m === "POST") return true;
  if (pathname === "/api/demo/ensure-pilot" && (m === "POST" || m === "GET")) return true;
  if (pathname.startsWith("/api/webhooks/")) return true;
  if (pathname === "/api/billing/webhook" && m === "POST") return true;
  if (pathname === "/api/portal/leads/ingest" && m === "POST") return true;
  // Meta OAuth redirect (browser returns from facebook.com; session cookie usually present)
  if (pathname === "/api/ads/oauth/callback" && m === "GET") return true;
  return false;
}

/**
 * Cookie presence gate for portal/admin UI + API auth consistency + CSRF.
 * Full role / tenant checks run in server layouts and route handlers.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const method = request.method;
  const requestId = correlationId(request);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", requestId);
  requestHeaders.set("x-sambhal-pathname", pathname);

  const isApi = pathname.startsWith("/api/");
  if (isApi) {
    requestHeaders.set("x-sambhal-api", "1");

    // CSRF for mutating cookie-authenticated APIs
    const csrf = checkCsrf(request, pathname);
    if (!csrf.ok) {
      const res = NextResponse.json(
        { error: "csrf_rejected", reason: csrf.reason },
        { status: 403 },
      );
      res.headers.set("x-request-id", requestId);
      return res;
    }

    // Unauthenticated protected API → JSON 401 (not /login redirect)
    const hasSession = Boolean(request.cookies.get(AUTH_COOKIE)?.value);
    if (!hasSession && !isPublicApi(pathname, method)) {
      const res = NextResponse.json({ error: "unauthorized" }, { status: 401 });
      res.headers.set("x-request-id", requestId);
      return res;
    }
  }

  if (
    (pathname.startsWith("/portal") || pathname.startsWith("/admin")) &&
    !request.cookies.get(AUTH_COOKIE)?.value
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    const redirect = NextResponse.redirect(url);
    redirect.headers.set("x-request-id", requestId);
    return redirect;
  }

  const res = NextResponse.next({
    request: { headers: requestHeaders },
  });
  res.headers.set("x-request-id", requestId);
  return res;
}

export const config = {
  matcher: ["/portal/:path*", "/admin/:path*", "/login", "/api/:path*"],
};
