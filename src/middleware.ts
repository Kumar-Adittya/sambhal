import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const AUTH_COOKIE = "sambhal_session";

/** Cookie presence gate only — full role checks run in server layouts/APIs (PGlite-safe). */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = Boolean(request.cookies.get(AUTH_COOKIE)?.value);

  if ((pathname.startsWith("/portal") || pathname.startsWith("/admin")) && !hasSession) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // Logged-in users hitting /login stay on login only if they log out first.
  // Role-based home is decided after login API (dealer → /portal, super → /admin).

  return NextResponse.next();
}

export const config = {
  matcher: ["/portal/:path*", "/admin/:path*", "/login"],
};
