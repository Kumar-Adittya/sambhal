#!/usr/bin/env node
/**
 * Disposable local validation for canonical migrations 030–035.
 *
 * - Applies the full migrations/*.sql set to an in-memory PGlite DB (no remote).
 * - Re-applies 030–035 to assert idempotency.
 * - Asserts key tables/columns/constraints exist.
 *
 * Does NOT connect to shared staging or production.
 * Usage: npm run validate:migrations
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const migrationsDir = path.join(root, "migrations");

const TARGET = [
  "030_wa_platform_meta_admin.sql",
  "031_wa_admin_suspension.sql",
  "032_wa_multi_connection.sql",
  "033_wa_multi_connection_hardening.sql",
  "034_wa_gateway_templates_webhooks.sql",
  "035_billing_pricing_wallet_completion.sql",
];

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function applyAll(db, files) {
  for (const file of files) {
    const sql = await readFile(path.join(migrationsDir, file), "utf8");
    await db.exec(sql);
  }
}

async function main() {
  const files = (await readdir(migrationsDir))
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const t of TARGET) {
    assert(files.includes(t), `missing canonical migration: ${t}`);
  }

  // Order check among 030–035
  const idxs = TARGET.map((t) => files.indexOf(t));
  for (let i = 1; i < idxs.length; i++) {
    assert(idxs[i] > idxs[i - 1], `migration order broken around ${TARGET[i]}`);
  }

  console.log("validate-migrations: starting disposable PGlite");
  const db = new PGlite();

  console.log(`validate-migrations: applying ${files.length} migrations (fresh)`);
  await applyAll(db, files);

  console.log("validate-migrations: re-applying 030–035 (idempotency)");
  await applyAll(db, TARGET);

  const checks = [
    {
      name: "wa_platform_meta_config",
      sql: `select count(*)::int as c from information_schema.tables
            where table_name = 'wa_platform_meta_config'`,
      expect: (r) => r.rows[0]?.c === 1,
    },
    {
      name: "wa_connections",
      sql: `select count(*)::int as c from information_schema.tables
            where table_name = 'wa_connections'`,
      expect: (r) => r.rows[0]?.c === 1,
    },
    {
      name: "wa_webhook_events",
      sql: `select count(*)::int as c from information_schema.tables
            where table_name = 'wa_webhook_events'`,
      expect: (r) => r.rows[0]?.c === 1,
    },
    {
      name: "account_provider_pricing",
      sql: `select count(*)::int as c from information_schema.tables
            where table_name = 'account_provider_pricing'`,
      expect: (r) => r.rows[0]?.c === 1,
    },
    {
      name: "account_wa.suspended_by_admin",
      sql: `select count(*)::int as c from information_schema.columns
            where table_name = 'account_wa' and column_name = 'suspended_by_admin'`,
      expect: (r) => r.rows[0]?.c === 1,
    },
    {
      name: "wa_connections unique (account_id,id) or pk",
      sql: `select count(*)::int as c from information_schema.table_constraints
            where table_name = 'wa_connections'
              and constraint_type in ('PRIMARY KEY','UNIQUE')`,
      expect: (r) => (r.rows[0]?.c ?? 0) >= 1,
    },
    {
      name: "pricing seed rows (draft categories)",
      sql: `select count(*)::int as c from provider_pricing
            where channel = 'whatsapp'
              and category in ('utility','marketing','authentication')`,
      expect: (r) => (r.rows[0]?.c ?? 0) >= 3,
    },
  ];

  for (const check of checks) {
    const result = await db.query(check.sql);
    assert(check.expect(result), `assertion failed: ${check.name}`);
    console.log(`  ok  ${check.name}`);
  }

  // Prisma mirror presence (files only — no deploy)
  const prismaRoot = path.join(root, "prisma", "migrations");
  const prismaDirs = await readdir(prismaRoot).catch(() => []);
  const expectedMirrors = [
    "20261206180000_wa_platform_meta_admin",
    "20261206200000_wa_admin_suspension",
    "20261206210000_wa_multi_connection",
    "20261206220000_wa_multi_connection_hardening",
    "20261206230000_wa_gateway_templates_webhooks",
    "20261206240000_billing_pricing_wallet_completion",
  ];
  for (const dir of expectedMirrors) {
    assert(prismaDirs.includes(dir), `missing prisma mirror: ${dir}`);
  }
  console.log("  ok  prisma mirrors 030–035");

  console.log("validate-migrations: PASS");
}

main().catch((error) => {
  console.error("validate-migrations: FAIL");
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
