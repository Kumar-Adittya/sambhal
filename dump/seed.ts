/**
 * Empty-database bootstrap: super_admin + Demo Realty pilot with feature samples.
 * Safe to call repeatedly — no-ops when any account already exists.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { sqlOne } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { ensureSubscriptionPlans } from "@/lib/billing/plans";
import { logInfo } from "@/lib/observability/logger";

export const BOOTSTRAP_ADMIN_EMAIL = "admin@sambhalhub.in";
export const BOOTSTRAP_ADMIN_NAME = "Sambhal Super Admin";
export const DEFAULT_ADMIN_PASSWORD = "admin1234";

export function bootstrapAdminPassword() {
  return process.env.BOOTSTRAP_ADMIN_PASSWORD?.trim() || DEFAULT_ADMIN_PASSWORD;
}

export function bootstrapPilotPassword() {
  return (
    process.env.BOOTSTRAP_PILOT_PASSWORD?.trim() ||
    process.env.PILOT_PASSWORD?.trim() ||
    "DemoPilot1234!"
  );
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

  const { ensurePilotTenant, PILOT_EMAIL, PILOT_SLUG } = await import(
    "@/lib/demo/pilot-tenant"
  );
  const pilot = await ensurePilotTenant({
    skipSeed: true,
    force: true,
    password: bootstrapPilotPassword(),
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
      email: PILOT_EMAIL,
      counts: pilot.counts,
    },
  };
}

export { showBootstrapLoginHints } from "@/lib/bootstrap-hints";
