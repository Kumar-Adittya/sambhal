import { NextResponse } from "next/server";
import {
  AUTH_COOKIE,
  createSession,
  DEMO_ACCOUNT_COOKIE,
  sessionCookieOptions,
} from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { ensureSeeded, sqlOne } from "@/lib/db";

export async function POST(request: Request) {
  await ensureSeeded();
  const body = (await request.json().catch(() => ({}))) as {
    email?: string;
    password?: string;
  };
  const email = body.email?.trim().toLowerCase();
  const password = body.password || "";
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password required" }, { status: 400 });
  }

  const user = await sqlOne<{
    id: string;
    email: string;
    name: string;
    role: "dealer_admin" | "super_admin";
    account_id: string | null;
    password_hash: string;
    active: boolean;
    slug: string | null;
  }>(
    `select u.id, u.email, u.name, u.role, u.account_id, u.password_hash, u.active, a.slug
     from portal_users u
     left join accounts a on a.id = u.account_id
     where lower(u.email) = $1`,
    [email],
  );

  if (!user || !user.active || !verifyPassword(password, user.password_hash)) {
    return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
  }

  const { token, expires } = await createSession(user.id);
  const redirectTo =
    user.role === "super_admin" ? "/admin" : "/portal";

  const res = NextResponse.json({
    ok: true,
    role: user.role,
    name: user.name,
    redirectTo,
  });
  res.cookies.set(AUTH_COOKIE, token, sessionCookieOptions(expires));

  if (user.role === "dealer_admin" && user.slug) {
    res.cookies.set(DEMO_ACCOUNT_COOKIE, user.slug, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 180,
    });
  }

  return res;
}
