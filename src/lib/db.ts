import { readdir, readFile } from "node:fs/promises";
import dns from "node:dns";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { resolveRuntimeDatabaseUrl } from "@/lib/resolve-database-url";

// Prefer IPv4 on Vercel / serverless (Supabase direct hosts are often IPv6-only).
try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Older Node — ignore.
}

const databaseUrl = resolveRuntimeDatabaseUrl();
let pool: pg.Pool | undefined;

function isLocalPgHost(connectionString: string): boolean {
  try {
    const host = new URL(connectionString.replace(/^postgresql:/i, "http:")).hostname;
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

function createPool(): pg.Pool {
  const local = isLocalPgHost(databaseUrl);
  return new pg.Pool({
    connectionString: databaseUrl,
    max: 5,
    connectionTimeoutMillis: 8_000,
    ...(local ? {} : { ssl: { rejectUnauthorized: false } }),
  });
}

type GlobalDb = typeof globalThis & {
  __sambhalPglite?: Promise<PGlite>;
  __sambhalSeed?: Promise<void>;
  /** >0 while the seed IIFE is running — lets nested helpers skip re-entry. */
  __sambhalSeedDepth?: number;
  /** Cached probe of DATABASE_URL — avoids retrying a dead remote on every query. */
  __sambhalPgMode?: "unknown" | "up" | "down";
};
const g = globalThis as GlobalDb;

/**
 * True when we should talk to Postgres. If DATABASE_URL is set but unreachable
 * (common after a bad temporary Supabase URL on Vercel), fall back to PGlite
 * so demo login / marketing still work.
 */
async function usePostgres(): Promise<boolean> {
  if (databaseUrl === "") return false;
  if (g.__sambhalPgMode === "up") return true;
  if (g.__sambhalPgMode === "down") return false;

  try {
    pool ??= createPool();
    await pool.query("select 1");
    g.__sambhalPgMode = "up";
    return true;
  } catch (error) {
    g.__sambhalPgMode = "down";
    console.error(
      "[sambhal] DATABASE_URL unreachable — falling back to in-memory PGlite demo DB.",
      error instanceof Error ? error.message : error,
    );
    try {
      await pool?.end();
    } catch {
      // ignore
    }
    pool = undefined;
    return false;
  }
}

async function localDb(): Promise<PGlite> {
  g.__sambhalPglite ??= startLocal().catch((error: unknown) => {
    g.__sambhalPglite = undefined;
    throw error;
  });
  return g.__sambhalPglite;
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  // usePostgres is a DB transport probe, not a React Hook.
  // eslint-disable-next-line react-hooks/rules-of-hooks -- named use* for readability; not React
  if (await usePostgres()) {
    pool ??= createPool();
    return (await pool.query(text, params)).rows as T[];
  }
  const db = await localDb();
  return (await db.query<T>(text, params)).rows;
}

export async function sqlOne<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T | null> {
  const rows = await sql<T>(text, params);
  return rows[0] ?? null;
}

type TxSql = {
  sql: typeof sql;
  sqlOne: typeof sqlOne;
};

/**
 * Run work in a single DB transaction (Postgres pool client or PGlite BEGIN/COMMIT).
 * Nested calls do not create savepoints — keep usage flat.
 */
export async function withTransaction<T>(fn: (tx: TxSql) => Promise<T>): Promise<T> {
  // usePostgres is a DB transport probe, not a React Hook.
  // eslint-disable-next-line react-hooks/rules-of-hooks -- named use* for readability; not React
  if (await usePostgres()) {
    pool ??= createPool();
    const client = await pool.connect();
    const txSql = async <R = Record<string, unknown>>(
      text: string,
      params: unknown[] = [],
    ): Promise<R[]> => (await client.query(text, params)).rows as R[];
    const txSqlOne = async <R = Record<string, unknown>>(
      text: string,
      params: unknown[] = [],
    ): Promise<R | null> => {
      const rows = await txSql<R>(text, params);
      return rows[0] ?? null;
    };
    try {
      await client.query("BEGIN");
      const result = await fn({ sql: txSql as typeof sql, sqlOne: txSqlOne as typeof sqlOne });
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  await sql("BEGIN");
  try {
    const result = await fn({ sql, sqlOne });
    await sql("COMMIT");
    return result;
  } catch (error) {
    await sql("ROLLBACK").catch(() => undefined);
    throw error;
  }
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite();
  const migrationsDir = path.join(process.cwd(), "migrations");
  const files = (await readdir(migrationsDir).catch(() => []))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await db.exec(await readFile(path.join(migrationsDir, file), "utf8"));
  }
  return db;
}

export async function ensureSeeded() {
  // Nested calls from seed helpers (e.g. createBrand → ensureSeeded) must not
  // await the in-flight seed promise or they deadlock forever.
  if ((g.__sambhalSeedDepth ?? 0) > 0) return;

  if (!g.__sambhalSeed) {
    g.__sambhalSeed = (async () => {
      g.__sambhalSeedDepth = (g.__sambhalSeedDepth ?? 0) + 1;
      try {
        const { isDemoBootstrapAllowed } = await import("@/lib/security/demo-bootstrap");
        const demoOk = isDemoBootstrapAllowed();
        const row = await sqlOne<{ c: number }>("select count(*)::int as c from accounts");
        if ((row?.c ?? 0) === 0) {
          // Fresh deploy: admin + pilot require BOOTSTRAP_* / PILOT_* env (no hardcoded secrets).
          const { loadEmptyDbDump } = await import("../../dump/seed");
          const dump = await loadEmptyDbDump({ force: true });
          if (!dump.ok) {
            console.error("[sambhal] empty-DB dump blocked:", dump.error);
          }
          if (demoOk) {
            // Local/dev: also seed Aura / NestFind / Sharma catalogue dealers.
            const { seedDemoData } = await import("./seed");
            await seedDemoData();
            // Local/dev: Aravali Crest Realty walkthrough agency (Gurugram).
            const { ensureWalkthroughTenant } = await import("@/lib/demo/walkthrough-tenant");
            await ensureWalkthroughTenant();
          }
        } else {
          const { ensurePortalIntegrations } = await import("./seed");
          if (demoOk) {
            const { ensurePortalUsers } = await import("./seed");
            await ensurePortalUsers();
          }
          await ensurePortalIntegrations();
        }
        // Retired platform placeholder tenant. Super admin is a user role, not an account.
        await sql(`delete from accounts where slug = 'sambhal-admin'`);
        const { ensureSubscriptionPlans } = await import("@/lib/billing/plans");
        await ensureSubscriptionPlans();
        const { ensureDemoSubscription } = await import("@/lib/billing/subscriptions");
        const demos = await sql<{ id: string }>(
          `select id from accounts where is_demo=true`,
        );
        for (const d of demos) {
          await ensureDemoSubscription(d.id, "growth");
        }
        // Phase 8: ensure Tenant → default Brand for every dealer account
        const { ensureDefaultBrand } = await import("@/lib/brands");
        const dealers = await sql<{ id: string }>(`select id from accounts`);
        for (const d of dealers) {
          await ensureDefaultBrand(d.id);
        }
        // Inbox wiring columns/tables (migration 024) — apply idempotently so
        // long-lived PGlite / unmigrated Postgres do not break message queries.
        const { ensureInboxSchema } = await import("@/lib/inbox/schema");
        await ensureInboxSchema();
        const { ensurePasswordResetSchema } = await import("@/lib/auth/password-reset");
        await ensurePasswordResetSchema();
        const { ensureTeamAndBotHoursSchema } = await import("@/lib/team/schema");
        await ensureTeamAndBotHoursSchema();
        // Call campaigns mock data for demo/pilot tenants (idempotent; no PSTN).
        const { ensureVoiceDemoForDemoAccounts } = await import("@/lib/voice/seed-demo");
        await ensureVoiceDemoForDemoAccounts();
        // Pilot Demo Realty is created via POST /api/demo/ensure-pilot (not here —
        // full pilot seed is too heavy for every cold-start request path).
      } finally {
        g.__sambhalSeedDepth = Math.max(0, (g.__sambhalSeedDepth ?? 1) - 1);
      }
    })().catch((error: unknown) => {
      g.__sambhalSeed = undefined;
      g.__sambhalSeedDepth = 0;
      throw error;
    });
  }
  await g.__sambhalSeed;
}
