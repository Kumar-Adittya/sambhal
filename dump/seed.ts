/**
 * Empty-database bootstrap: super_admin + Demo Realty pilot with feature samples.
 * Safe to call repeatedly — no-ops when any account already exists.
 *
 * Pilot email/password must come from env (never hardcoded):
 *   BOOTSTRAP_PILOT_EMAIL / PILOT_EMAIL
 *   BOOTSTRAP_PILOT_PASSWORD / PILOT_PASSWORD
 *
 * Admin password from BOOTSTRAP_ADMIN_PASSWORD (required; no codebase default).
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { sqlOne } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { ensureSubscriptionPlans } from "@/lib/billing/plans";
import { logInfo } from "@/lib/observability/logger";
import {
  getPilotCredentialsOrThrow,
  PILOT_SLUG,
} from "@/lib/demo/pilot-credentials";

export const BOOTSTRAP_ADMIN_EMAIL =
  process.env.BOOTSTRAP_ADMIN_EMAIL?.trim() || "admin@sambhalhub.in";
export const BOOTSTRAP_ADMIN_NAME = "Sambhal Super Admin";

export function bootstrapAdminPassword() {
  return process.env.BOOTSTRAP_ADMIN_PASSWORD?.trim() || "";
}

export async function readDumpManifest() {
  const file = path.join(process.cwd(), "dump", "manifest.json");
  const raw = await readFile(file, "utf8");
  return JSON.parse(raw) as {
    version: number;
    name: string;
    logins: Record<string, unknown>;
  };
}

export async function shouldLoadEmptyDbDump() {
  const row = await sqlOne<{ c: number }>("select count(*)::int as c from accounts");
  return (row?.c ?? 0) === 0;
}

/**
 * Creates admin + full pilot tenant when the DB is empty.
 * Bypasses ALLOW_DEMO_SEED — intended only for the empty-DB bootstrap path.
 */
export async function loadEmptyDbDump(opts?: { force?: boolean }) {
  if (!opts?.force && !(await shouldLoadEmptyDbDump())) {
    return { ok: true as const, skipped: true as const, reason: "accounts_exist" };
  }

  await ensureSubscriptionPlans();

  const adminPassword = bootstrapAdminPassword();
  if (!adminPassword || adminPassword.length < 8) {
    return {
      ok: false as const,
      error: "BOOTSTRAP_ADMIN_PASSWORD required (≥8 chars); no hardcoded admin password",
    };
  }

  let pilotCreds: { email: string; password: string; slug: string };
  try {
    pilotCreds = getPilotCredentialsOrThrow("dump.loadEmptyDbDump");
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "pilot_credentials_missing_in_env",
    };
  }

  let admin = await sqlOne<{ id: string }>(
    `select id from portal_users where lower(email) = lower($1)`,
    [BOOTSTRAP_ADMIN_EMAIL],
  );
  if (!admin) {
    admin = await sqlOne<{ id: string }>(
      `insert into portal_users (email, name, password_hash, role, account_id, active)
       values ($1,$2,$3,'super_admin',null,true)
       returning id`,
      [BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_NAME, hashPassword(adminPassword)],
    );
  }

  const { ensurePilotTenant } = await import("@/lib/demo/pilot-tenant");
  const pilot = await ensurePilotTenant({
    skipSeed: true,
    force: true,
    email: pilotCreds.email,
    password: pilotCreds.password,
  });
  if (!pilot.ok) {
    return { ok: false as const, error: pilot.error, admin_id: admin?.id };
  }

  logInfo("dump.empty_db_loaded", {
    admin_id: admin?.id,
    pilot_account_id: pilot.account.id,
    slug: PILOT_SLUG,
  });

  return {
    ok: true as const,
    skipped: false as const,
    admin: { id: admin?.id, email: BOOTSTRAP_ADMIN_EMAIL },
    pilot: {
      account_id: pilot.account.id,
      slug: PILOT_SLUG,
      email: pilotCreds.email,
      counts: pilot.counts,
    },
  };
}

export { showBootstrapLoginHints } from "@/lib/bootstrap-hints";
