/**
 * Production / Vercel build:
 * - When DATABASE_URL is set, apply full SQL migrations (migrations/*.sql)
 *   so the Next.js app has every table it queries.
 * - Always run next build.
 *
 * Prisma (`npm run db:setup`) remains available for Prisma-managed DBs / seeding.
 * Local demo (`npm run dev`) uses PGlite and does not use this script.
 */
import { spawnSync } from "node:child_process";

function run(command, args) {
  const result = spawnSync(command, args, {
    stdio: "inherit",
    shell: process.platform === "win32",
    env: process.env,
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";

if (databaseUrl !== "") {
  console.log("build: DATABASE_URL set — applying SQL migrations (scripts/migrate.mjs)");
  run("node", ["scripts/migrate.mjs"]);
} else {
  console.log("build: no DATABASE_URL — skipping migrate (demo/PGlite path)");
}

run("npx", ["next", "build"]);
