import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
let pool: pg.Pool | undefined;

type GlobalDb = typeof globalThis & {
  __sambhalPglite?: Promise<PGlite>;
  __sambhalSeed?: Promise<void>;
};
const g = globalThis as GlobalDb;

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl !== "") {
    pool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
    return (await pool.query(text, params)).rows as T[];
  }
  g.__sambhalPglite ??= startLocal().catch((error: unknown) => {
    g.__sambhalPglite = undefined;
    throw error;
  });
  const db = await g.__sambhalPglite;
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
  if (databaseUrl !== "") {
    pool ??= new pg.Pool({ connectionString: databaseUrl, max: 5 });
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
  if (!g.__sambhalSeed) {
    g.__sambhalSeed = (async () => {
      const row = await sqlOne<{ c: number }>("select count(*)::int as c from accounts");
      if ((row?.c ?? 0) === 0) {
        const { seedDemoData } = await import("./seed");
        await seedDemoData();
      } else {
        // Existing DBs (e.g. Vercel Postgres) still get demo logins if missing
        const { ensurePortalUsers, ensurePortalIntegrations } = await import("./seed");
        await ensurePortalUsers();
        await ensurePortalIntegrations();
      }
      // Isolated pilot tenant for dealer demos (idempotent; never resets).
      // skipSeed: we are already inside ensureSeeded — do not re-enter.
      const { ensurePilotTenant } = await import("@/lib/demo/pilot-tenant");
      await ensurePilotTenant({ skipSeed: true });

      const { ensureSubscriptionPlans } = await import("@/lib/billing/plans");
      await ensureSubscriptionPlans();
      const { ensureDemoSubscription } = await import("@/lib/billing/subscriptions");
      const demos = await sql<{ id: string }>(
        `select id from accounts where is_demo=true and slug <> 'sambhal-admin'`,
      );
      for (const d of demos) {
        await ensureDemoSubscription(d.id, "growth");
      }
      // Phase 8: ensure Tenant → default Brand for every dealer account
      const { ensureDefaultBrand } = await import("@/lib/brands");
      const dealers = await sql<{ id: string }>(
        `select id from accounts where slug <> 'sambhal-admin'`,
      );
      for (const d of dealers) {
        await ensureDefaultBrand(d.id);
      }
    })().catch((error: unknown) => {
      g.__sambhalSeed = undefined;
      throw error;
    });
  }
  await g.__sambhalSeed;
}
