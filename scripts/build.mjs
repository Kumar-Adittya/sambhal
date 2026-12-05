/**
 * Production / Vercel build:
 * - When DATABASE_URL is set, apply full SQL migrations (migrations/*.sql)
 *   so the Next.js app has every table it queries.
 * - Always run next build.
 *
 * Connection-class migrate failures (bad temporary Supabase URL, SSL, DNS)
 * soft-fail so marketing/frontend deploys are not blocked; SQL migrate errors
 * still fail the build. Set MIGRATE_STRICT=1 to fail the build on any migrate error.
 *
 * Prisma (`npm run db:setup`) remains available for Prisma-managed DBs / seeding.
 * Local demo (`npm run dev`) uses PGlite and does not use this script.
 */
import { spawnSync } from "node:child_process";
import { resolveDatabaseUrls } from "./resolve-database-url.mjs";

function run(command, args, { allowExitCodes = [0] } = {}) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
  });
  const status = result.status ?? 1;
  if (!allowExitCodes.includes(status)) {
    process.exit(status);
  }
  return status;
}

const resolved = resolveDatabaseUrls();
const databaseUrl = resolved.url;
const migrateStrict =
  process.env.MIGRATE_STRICT === "1" || process.env.MIGRATE_STRICT === "true";
const skipMigrate =
  process.env.SKIP_DB_MIGRATE === "1" || process.env.SKIP_DB_MIGRATE === "true";

if (skipMigrate) {
  console.log("build: SKIP_DB_MIGRATE set — skipping migrate");
} else if (databaseUrl !== "") {
  console.log(
    `build: Postgres URL resolved via ${resolved.source} — applying SQL migrations (scripts/migrate.mjs)`,
  );
  // Exit 10 = connection/auth class error from migrate.mjs
  const status = run("node", ["scripts/migrate.mjs"], {
    allowExitCodes: migrateStrict ? [0] : [0, 10],
  });
  if (status === 10) {
    console.warn(
      "build: migrate could not connect to Postgres — continuing with next build.\n" +
        "build: portal/API routes will fail until DATABASE_URL / DATABASENEW_* is fixed.\n" +
        "build: set MIGRATE_STRICT=1 on Vercel to fail the deploy when migrate cannot connect.",
    );
  }
} else {
  console.log("build: no usable DATABASE_URL — skipping migrate (demo/PGlite path)");
}

run("npx", ["next", "build"]);
