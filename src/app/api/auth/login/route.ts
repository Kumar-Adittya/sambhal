import { NextResponse } from "next/server";
import {
  AUTH_COOKIE,
  createSession,
  DEMO_ACCOUNT_COOKIE,
  sessionCookieOptions,
  signedInAppPath,
} from "@/lib/auth";
import { verifyPassword } from "@/lib/password";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { logWarn, logInfo, logError, maskPii } from "@/lib/observability/logger";

export async function POST(request: Request) {
  try {
    await ensureSeeded();

    const body = (await request.json().catch(() => ({}))) as {
      email?: string;
      password?: string;
    };
    const email = body.email?.trim().toLowerCase();
    const password = body.password || "";
    // Per-IP + email so credential stuffing one address does not lock unrelated users on the same NAT.
    const limited = enforceRateLimit(request, "login", email || "missing");
    if (limited) return limited;
    if (!email || !password) {
      return NextResponse.json({ error: "Email and password required" }, { status: 400 });
    }

    const user = await sqlOne<{
      id: string;
      email: string;
      name: string;
      role: "dealer_admin" | "super_admin" | "agent";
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
      logWarn("auth.login_failed", { email: maskPii(email) });
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }
    logInfo("auth.login_ok", { user_id: user.id, role: user.role });

    const { token, expires } = await createSession(user.id, user.email);
    const redirectTo = signedInAppPath(user.role);

    const res = NextResponse.json({
      ok: true,
      role: user.role,
      name: user.name,
      redirectTo,
    });
    res.cookies.set(AUTH_COOKIE, token, sessionCookieOptions(expires));

    if ((user.role === "dealer_admin" || user.role === "agent") && user.slug) {
      res.cookies.set(DEMO_ACCOUNT_COOKIE, user.slug, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 180,
      });
    }

    return res;
  } catch (error) {
    logError("auth.login_error", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return NextResponse.json(
      { error: "Login temporarily unavailable. Please try again." },
      { status: 503 },
    );
  }
}
