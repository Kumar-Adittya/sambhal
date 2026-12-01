import { NextResponse } from "next/server";
import { AUTH_COOKIE, DEMO_ACCOUNT_COOKIE, sessionCookieOptions } from "@/lib/auth";
import { isSlugAvailable, registerDealer } from "@/lib/billing/registration";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";

export async function GET(request: Request) {
  const limited = enforceRateLimit(request, "register", "slug-check");
  if (limited) return limited;
  const url = new URL(request.url);
  const slug = url.searchParams.get("slug");
  if (!slug) return NextResponse.json({ error: "slug required" }, { status: 400 });
  const available = await isSlugAvailable(slug);
  return NextResponse.json({ slug, available });
}

export async function POST(request: Request) {
  const limited = enforceRateLimit(request, "register");
  if (limited) return limited;
  const body = (await request.json()) as {
    email?: string;
    password?: string;
    agency_name?: string;
    owner_name?: string;
    mobile?: string;
    slug?: string;
  };

  const result = await registerDealer({
    email: String(body.email || ""),
    password: String(body.password || ""),
    agencyName: String(body.agency_name || ""),
    ownerName: String(body.owner_name || ""),
    mobile: String(body.mobile || ""),
    slug: body.slug,
  });

  if (!result.ok) {
    return NextResponse.json(result, { status: 400 });
  }

  const res = NextResponse.json({
    ok: true,
    account_id: result.account_id,
    slug: result.slug,
    redirectTo: "/onboarding",
  });
  res.cookies.set(
    AUTH_COOKIE,
    result.session.token,
    sessionCookieOptions(result.session.expires),
  );
  res.cookies.set(DEMO_ACCOUNT_COOKIE, result.slug, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  return res;
}
