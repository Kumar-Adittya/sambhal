import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import type { PortalRole } from "@/lib/auth";
import {
  defaultModuleMap,
  isKnownModule,
  listPortalModules,
  moduleKeyForPath,
} from "@/lib/access/modules";

let ready: Promise<void> | null = null;

export async function ensureModuleAccessSchema() {
  if (!ready) {
    ready = (async () => {
      await sql(`
        create table if not exists account_module_access (
          account_id uuid not null references accounts(id) on delete cascade,
          module_key text not null,
          enabled boolean not null default true,
          updated_by_user_id uuid references portal_users(id) on delete set null,
          updated_at timestamptz not null default now(),
          primary key (account_id, module_key)
        )
      `);
      await sql(`
        create table if not exists user_module_access (
          user_id uuid not null references portal_users(id) on delete cascade,
          module_key text not null,
          enabled boolean not null default true,
          updated_by_user_id uuid references portal_users(id) on delete set null,
          updated_at timestamptz not null default now(),
          primary key (user_id, module_key)
        )
      `);
      await sql(
        `create index if not exists account_module_access_account_idx on account_module_access (account_id)`,
      ).catch(() => undefined);
      await sql(
        `create index if not exists user_module_access_user_idx on user_module_access (user_id)`,
      ).catch(() => undefined);
    })().catch((err) => {
      ready = null;
      throw err;
    });
  }
  await ready;
}

function applyRows(
  base: Record<string, boolean>,
  rows: { module_key: string; enabled: boolean }[],
) {
  if (!rows.length) return { ...base };
  const next = { ...base };
  for (const row of rows) {
    if (!isKnownModule(row.module_key)) continue;
    next[row.module_key] = Boolean(row.enabled);
  }
  return next;
}

/** Dealer (account) module matrix. Missing rows → catalog dealer defaults. */
export async function getAccountModuleAccess(accountId: string): Promise<Record<string, boolean>> {
  await ensureSeeded();
  await ensureModuleAccessSchema();
  const rows = await sql<{ module_key: string; enabled: boolean }>(
    `select module_key, enabled from account_module_access where account_id=$1`,
    [accountId],
  );
  return applyRows(defaultModuleMap("dealer"), rows);
}

/** Agent (user) module matrix before intersecting with account. */
export async function getUserModuleAccess(userId: string): Promise<Record<string, boolean>> {
  await ensureSeeded();
  await ensureModuleAccessSchema();
  const rows = await sql<{ module_key: string; enabled: boolean }>(
    `select module_key, enabled from user_module_access where user_id=$1`,
    [userId],
  );
  return applyRows(defaultModuleMap("agent"), rows);
}

/**
 * Effective modules for the signed-in portal user.
 * dealer_admin / super_admin → account ceiling.
 * agent → user grants ∩ account ceiling.
 */
export async function getEffectiveModuleAccess(input: {
  accountId: string;
  userId: string;
  role: PortalRole;
}): Promise<Record<string, boolean>> {
  const account = await getAccountModuleAccess(input.accountId);
  if (input.role === "dealer_admin" || input.role === "super_admin") {
    return account;
  }
  const user = await getUserModuleAccess(input.userId);
  const out: Record<string, boolean> = {};
  for (const m of listPortalModules()) {
    out[m.key] = Boolean(account[m.key]) && Boolean(user[m.key]);
  }
  return out;
}

export async function setAccountModuleAccess(input: {
  accountId: string;
  modules: Record<string, boolean>;
  actorUserId?: string | null;
}) {
  await ensureSeeded();
  await ensureModuleAccessSchema();
  for (const m of listPortalModules()) {
    const enabled = Boolean(input.modules[m.key]);
    await sql(
      `insert into account_module_access (account_id, module_key, enabled, updated_by_user_id, updated_at)
       values ($1,$2,$3,$4,now())
       on conflict (account_id, module_key) do update set
         enabled=excluded.enabled,
         updated_by_user_id=excluded.updated_by_user_id,
         updated_at=now()`,
      [input.accountId, m.key, enabled, input.actorUserId ?? null],
    );
  }
  // Agents cannot keep modules the dealer lost — strip disabled keys from user grants.
  const disabled = listPortalModules()
    .filter((m) => !input.modules[m.key])
    .map((m) => m.key);
  if (disabled.length) {
    await sql(
      `update user_module_access u
       set enabled=false, updated_at=now(), updated_by_user_id=$2
       from portal_users p
       where u.user_id=p.id and p.account_id=$1 and u.module_key = any($3::text[])`,
      [input.accountId, input.actorUserId ?? null, disabled],
    );
  }
  return getAccountModuleAccess(input.accountId);
}

export async function setUserModuleAccess(input: {
  accountId: string;
  userId: string;
  modules: Record<string, boolean>;
  actorUserId?: string | null;
}) {
  await ensureSeeded();
  await ensureModuleAccessSchema();
  const member = await sqlOne<{ id: string; role: string }>(
    `select id, role from portal_users where account_id=$1 and id=$2`,
    [input.accountId, input.userId],
  );
  if (!member) throw new Error("user_not_found");
  if (member.role !== "agent") throw new Error("only_agents");

  const account = await getAccountModuleAccess(input.accountId);
  for (const m of listPortalModules()) {
    // Never grant above the dealer ceiling.
    const enabled = Boolean(account[m.key]) && Boolean(input.modules[m.key]);
    await sql(
      `insert into user_module_access (user_id, module_key, enabled, updated_by_user_id, updated_at)
       values ($1,$2,$3,$4,now())
       on conflict (user_id, module_key) do update set
         enabled=excluded.enabled,
         updated_by_user_id=excluded.updated_by_user_id,
         updated_at=now()`,
      [input.userId, m.key, enabled, input.actorUserId ?? null],
    );
  }
  return getEffectiveModuleAccess({
    accountId: input.accountId,
    userId: input.userId,
    role: "agent",
  });
}

export function canAccessModule(
  modules: Record<string, boolean> | undefined,
  moduleKey: string | null | undefined,
) {
  if (!moduleKey) return true;
  if (!modules) return true;
  if (!(moduleKey in modules)) return true;
  return Boolean(modules[moduleKey]);
}

/** Safe landing path when the current route is denied. */
export function fallbackPortalPath(modules: Record<string, boolean>) {
  const preferred = ["inbox", "leads", "follow-ups", "visits", "callbacks", "dashboard", "settings"];
  for (const key of preferred) {
    if (modules[key]) {
      const def = listPortalModules().find((m) => m.key === key);
      if (def) return def.href.split("?")[0] || def.href;
    }
  }
  const first = listPortalModules().find((m) => modules[m.key]);
  return first ? first.href.split("?")[0] || first.href : "/portal/settings";
}

export function assertPathAllowed(
  pathname: string,
  modules: Record<string, boolean>,
): { ok: true } | { ok: false; redirectTo: string } {
  // Always allow settings shell so users can recover / change password.
  if (pathname === "/portal/settings" || pathname.startsWith("/portal/settings/")) {
    return { ok: true };
  }
  const key = moduleKeyForPath(pathname);
  if (!key || canAccessModule(modules, key)) return { ok: true };
  return { ok: false, redirectTo: fallbackPortalPath(modules) };
}

export { moduleKeyForPath, listPortalModules };
