import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";

export const AUTH_COOKIE = "sambhal_session";
export const DEMO_ACCOUNT_COOKIE = "sambhal_account_slug";

export type PortalRole = "dealer_admin" | "super_admin";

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

export function newSessionToken() {
  return createHash("sha256").update(randomBytes(48)).digest("hex");
}

export async function createSession(userId: string) {
  await ensureSeeded();
  const token = newSessionToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await sql(
    `insert into auth_sessions (token, user_id, expires_at) values ($1,$2,$3)`,
    [token, userId, expires.toISOString()],
  );
  return { token, expires };
}

export async function destroySession(token: string | undefined) {
  if (!token) return;
  await ensureSeeded();
  await sql(`delete from auth_sessions where token = $1`, [token]);
}

/** Per-request memo — layout + page share one session lookup during navigation. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  await ensureSeeded();
  const jar = await cookies();
  const token = jar.get(AUTH_COOKIE)?.value;
  if (!token) return null;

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

export async function requireDealerAccess() {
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
