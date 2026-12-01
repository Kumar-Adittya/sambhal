import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const AUTH_COOKIE = "sambhal_session";

function correlationId(request: NextRequest) {
  const existing = request.headers.get("x-request-id") || request.headers.get("x-correlation-id");
  if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
  return crypto.randomUUID();
}

/**
 * Cookie presence gate for portal/admin UI + request correlation for APIs.
 * Full role / tenant checks run in server layouts and route handlers.
 * Rate limits are enforced in route handlers (Node) so counters share process
 * state with webhook helpers — Edge isolates would split those maps.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const requestId = correlationId(request);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", requestId);

  if ((pathname.startsWith("/portal") || pathname.startsWith("/admin")) && !request.cookies.get(AUTH_COOKIE)?.value) {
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
