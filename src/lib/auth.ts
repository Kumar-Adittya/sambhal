import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";

export const AUTH_COOKIE = "sambhal_session";
export const DEMO_ACCOUNT_COOKIE = "sambhal_account_slug";

export type PortalRole = "dealer_admin" | "super_admin" | "agent";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: PortalRole;
  account_id: string | null;
  active: boolean;
};

export { hashPassword, verifyPassword };

const SESSION_DAYS = 14;

function sessionSecret() {
  return (
    process.env.AUTH_SESSION_SECRET?.trim() ||
    process.env.PORTAL_CREDENTIALS_KEY?.trim() ||
    "sambhal-demo-session-v1"
  );
}

/** Signed cookie payload so sessions survive ephemeral PGlite / multi-instance demos. */
function signSessionPayload(email: string, expires: Date) {
  const body = Buffer.from(
    JSON.stringify({ email: email.toLowerCase(), exp: expires.getTime() }),
    "utf8",
  ).toString("base64url");
  const sig = createHmac("sha256", sessionSecret()).update(body).digest("base64url");
  return `v1.${body}.${sig}`;
}

function readSignedSession(token: string): { email: string; exp: number } | null {
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return null;
  const [, body, sig] = parts;
  if (!body || !sig) return null;
  const expected = createHmac("sha256", sessionSecret()).update(body).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      email?: string;
      exp?: number;
    };
    if (!parsed.email || typeof parsed.exp !== "number") return null;
    if (parsed.exp < Date.now()) return null;
    return { email: parsed.email.toLowerCase(), exp: parsed.exp };
  } catch {
    return null;
  }
}

export function newSessionToken() {
  return createHash("sha256").update(randomBytes(48)).digest("hex");
}

export async function createSession(userId: string, email?: string) {
  await ensureSeeded();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  const userEmail =
    email?.toLowerCase() ||
    (
      await sqlOne<{ email: string }>(`select email from portal_users where id=$1`, [userId])
    )?.email?.toLowerCase();
  if (!userEmail) {
    throw new Error("create_session_missing_email");
  }

  // Best-effort DB session row (works on shared Postgres; ignored on ephemeral PGlite).
  const dbToken = newSessionToken();
  try {
    await sql(`insert into auth_sessions (token, user_id, expires_at) values ($1,$2,$3)`, [
      dbToken,
      userId,
      expires.toISOString(),
    ]);
  } catch {
    // Demo / PGlite path — signed cookie is enough.
  }

  return { token: signSessionPayload(userEmail, expires), expires };
}

export async function destroySession(token: string | undefined) {
  if (!token) return;
  await ensureSeeded();
  // Clear legacy DB tokens and ignore signed cookies (client clears the cookie).
  if (!token.startsWith("v1.")) {
    await sql(`delete from auth_sessions where token = $1`, [token]);
  }
}

/** Per-request memo — layout + page share one session lookup during navigation. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  await ensureSeeded();
  const jar = await cookies();
  const token = jar.get(AUTH_COOKIE)?.value;
  if (!token) return null;

  const signed = readSignedSession(token);
  if (signed) {
    const row = await sqlOne<SessionUser>(
      `select u.id, u.email, u.name, u.role, u.account_id, u.active
       from portal_users u
       where lower(u.email) = $1`,
      [signed.email],
    );
    if (!row || !row.active) return null;
    return row;
  }

  // Legacy DB-token sessions (pre-signed-cookie deploys)
  const row = await sqlOne<SessionUser & { expires_at: string }>(
    `select u.id, u.email, u.name, u.role, u.account_id, u.active, s.expires_at
     from auth_sessions s
     join portal_users u on u.id = s.user_id
     where s.token = $1`,
    [token],
  );
  if (!row || !row.active) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await sql(`delete from auth_sessions where token = $1`, [token]);
    return null;
  }
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    account_id: row.account_id,
    active: row.active,
  };
});

export async function requireUser(opts?: { role?: PortalRole | PortalRole[] }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (opts?.role) {
    const allowed = Array.isArray(opts.role) ? opts.role : [opts.role];
    if (!allowed.includes(user.role)) {
      redirect(user.role === "super_admin" ? "/admin" : "/portal");
    }
  }
  return user;
}

export function signedInAppPath(role: PortalRole) {
  if (role === "super_admin") return "/admin";
  if (role === "agent") return "/portal/inbox";
  return "/portal";
}

export async function requireDealerAccess() {
  return requireUser({ role: ["dealer_admin", "super_admin", "agent"] });
}

/** Owner / tenant admin only — not inbox agents. */
export async function requireTenantAdmin() {
  return requireUser({ role: ["dealer_admin", "super_admin"] });
}

export async function requireSuperAdmin() {
  return requireUser({ role: "super_admin" });
}

export function sessionCookieOptions(expires: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
    expires,
  };
}
