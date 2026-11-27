import { NextResponse } from "next/server";
import { DEMO_ACCOUNT_COOKIE, getSessionUser } from "@/lib/auth";
import { ensureSeeded, sqlOne } from "@/lib/db";

/** Demo account switcher — super_admin only (architecture: dealers stay on their account_id). */
export async function POST(request: Request) {
  await ensureSeeded();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Login required" }, { status: 401 });
  }
  if (user.role !== "super_admin") {
    return NextResponse.json(
      { error: "Only super admin can switch dealer accounts" },
      { status: 403 },
    );
  }

  const body = (await request.json()) as { slug?: string };
  const slug = body.slug?.trim();
  if (!slug) {
    return NextResponse.json({ error: "slug required" }, { status: 400 });
  }
  const account = await sqlOne(`select id from accounts where slug = $1`, [slug]);
  if (!account) {
    return NextResponse.json({ error: "unknown account" }, { status: 404 });
  }
  const res = NextResponse.json({ ok: true, slug });
  res.cookies.set(DEMO_ACCOUNT_COOKIE, slug, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
  return res;
}
