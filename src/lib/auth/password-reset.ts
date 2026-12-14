import { createHash, randomBytes } from "node:crypto";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { logInfo, maskPii } from "@/lib/observability/logger";

const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const MIN_PASSWORD_LEN = 8;

let schemaReady: Promise<void> | null = null;

/** Idempotent DDL so PGlite / unmigrated Postgres still accept reset tokens. */
export async function ensurePasswordResetSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql(`
        alter table portal_users
          add column if not exists password_updated_at timestamptz
      `);
      await sql(`
        create table if not exists password_reset_tokens (
          id uuid primary key default gen_random_uuid(),
          user_id uuid not null references portal_users(id) on delete cascade,
          token_hash text not null unique,
          expires_at timestamptz not null,
          used_at timestamptz,
          created_at timestamptz not null default now()
        )
      `);
      await sql(`
        create index if not exists password_reset_tokens_user_idx
          on password_reset_tokens(user_id, created_at desc)
      `);
      await sql(`
        create index if not exists password_reset_tokens_expires_idx
          on password_reset_tokens(expires_at)
      `);
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  await schemaReady;
}

function hashToken(raw: string) {
  return createHash("sha256").update(raw).digest("hex");
}

function appOriginFromRequest(request?: Request) {
  const env =
    process.env.APP_ORIGIN?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "";
  if (env) return env.replace(/\/$/, "");
  if (request) {
    try {
      return new URL(request.url).origin;
    } catch {
      /* ignore */
    }
  }
  return "";
}

export function buildResetUrl(rawToken: string, request?: Request) {
  const origin = appOriginFromRequest(request);
  const path = `/login/reset-password?token=${encodeURIComponent(rawToken)}`;
  return origin ? `${origin}${path}` : path;
}

export function validateNewPassword(password: string): string | null {
  if (!password || password.length < MIN_PASSWORD_LEN) {
    return `Password must be at least ${MIN_PASSWORD_LEN} characters`;
  }
  return null;
}

/**
 * Create a one-time reset token for an active user. Returns null when email is unknown
 * (caller still returns an opaque success response).
 */
export async function createPasswordResetToken(email: string) {
  await ensureSeeded();
  await ensurePasswordResetSchema();

  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;

  const user = await sqlOne<{ id: string; email: string; name: string; active: boolean }>(
    `select id, email, name, active from portal_users where lower(email)=$1`,
    [normalized],
  );
  if (!user || !user.active) return null;

  // Invalidate outstanding unused tokens for this user
  await sql(
    `update password_reset_tokens set used_at=now()
     where user_id=$1 and used_at is null`,
    [user.id],
  );

  const raw = randomBytes(32).toString("base64url");
  const tokenHash = hashToken(raw);
  const expires = new Date(Date.now() + TOKEN_TTL_MS);

  await sql(
    `insert into password_reset_tokens (user_id, token_hash, expires_at)
     values ($1,$2,$3)`,
    [user.id, tokenHash, expires.toISOString()],
  );

  logInfo("auth.password_reset_token_created", {
    email: maskPii(user.email),
    expires_at: expires.toISOString(),
  });

  return {
    userId: user.id,
    email: user.email,
    name: user.name,
    rawToken: raw,
    expiresAt: expires,
  };
}

export async function consumePasswordResetToken(rawToken: string, newPassword: string) {
  await ensureSeeded();
  await ensurePasswordResetSchema();

  const passwordError = validateNewPassword(newPassword);
  if (passwordError) return { ok: false as const, error: passwordError };

  const token = String(rawToken || "").trim();
  if (!token) return { ok: false as const, error: "Invalid or expired reset link" };

  const tokenHash = hashToken(token);
  const row = await sqlOne<{
    id: string;
    user_id: string;
    expires_at: string;
    used_at: string | null;
  }>(
    `select id, user_id, expires_at, used_at from password_reset_tokens where token_hash=$1`,
    [tokenHash],
  );

  if (!row || row.used_at || new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false as const, error: "Invalid or expired reset link" };
  }

  const user = await sqlOne<{ id: string; active: boolean }>(
    `select id, active from portal_users where id=$1`,
    [row.user_id],
  );
  if (!user || !user.active) {
    return { ok: false as const, error: "Invalid or expired reset link" };
  }

  await sql(
    `update portal_users
     set password_hash=$2, password_updated_at=now(), updated_at=now()
     where id=$1`,
    [user.id, hashPassword(newPassword)],
  );
  await sql(`update password_reset_tokens set used_at=now() where id=$1`, [row.id]);
  await sql(
    `update password_reset_tokens set used_at=now()
     where user_id=$1 and used_at is null`,
    [user.id],
  );
  try {
    await sql(`delete from auth_sessions where user_id=$1`, [user.id]);
  } catch {
    /* optional on ephemeral stores */
  }

  logInfo("auth.password_reset_completed", { user_id: user.id });
  return { ok: true as const, userId: user.id };
}

export async function changePasswordForUser(
  userId: string,
  currentPassword: string,
  newPassword: string,
) {
  await ensureSeeded();
  await ensurePasswordResetSchema();

  const passwordError = validateNewPassword(newPassword);
  if (passwordError) return { ok: false as const, error: passwordError };
  if (!currentPassword) return { ok: false as const, error: "Current password required" };

  const user = await sqlOne<{ id: string; password_hash: string; active: boolean }>(
    `select id, password_hash, active from portal_users where id=$1`,
    [userId],
  );
  if (!user || !user.active) return { ok: false as const, error: "Unauthorized" };
  if (!verifyPassword(currentPassword, user.password_hash)) {
    return { ok: false as const, error: "Current password is incorrect" };
  }
  if (currentPassword === newPassword) {
    return { ok: false as const, error: "New password must be different" };
  }

  await sql(
    `update portal_users
     set password_hash=$2, password_updated_at=now(), updated_at=now()
     where id=$1`,
    [user.id, hashPassword(newPassword)],
  );
  // Keep current signed cookie; drop legacy DB sessions for this user.
  try {
    await sql(`delete from auth_sessions where user_id=$1`, [user.id]);
  } catch {
    /* optional */
  }

  logInfo("auth.password_changed", { user_id: user.id });
  return { ok: true as const };
}

export async function deliverPasswordResetEmail(input: {
  to: string;
  name: string;
  resetUrl: string;
}) {
  const { sendEmailMessage } = await import("@/lib/communications/providers");
  const subject = "Reset your Sambhaal password";
  const body = [
    `Hi ${input.name || "there"},`,
    "",
    "We received a request to reset your Sambhaal password.",
    "Open this link within the next hour to choose a new password:",
    input.resetUrl,
    "",
    "If you did not request this, you can ignore this email.",
    "",
    "— Sambhaal",
  ].join("\n");

  const result = await sendEmailMessage({
    to: input.to,
    subject,
    body,
    html: `<p>Hi ${escapeHtml(input.name || "there")},</p>
<p>We received a request to reset your Sambhaal password.</p>
<p><a href="${escapeAttr(input.resetUrl)}">Choose a new password</a></p>
<p>This link expires in one hour. If you did not request this, ignore this email.</p>
<p>— Sambhaal</p>`,
    idempotencyKey: `pwd_reset_${createHash("sha256").update(input.resetUrl).digest("hex").slice(0, 24)}`,
  });

  return result;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(value: string) {
  return escapeHtml(value).replace(/'/g, "&#39;");
}

export function isDevPasswordResetReveal() {
  return process.env.NODE_ENV !== "production" && process.env.VERCEL_ENV !== "production";
}
