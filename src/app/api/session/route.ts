import { NextResponse } from "next/server";
import { DEMO_ACCOUNT_COOKIE } from "@/lib/session";
import { ensureSeeded, sqlOne } from "@/lib/db";

export async function POST(request: Request) {
  await ensureSeeded();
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
