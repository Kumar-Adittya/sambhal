import { readdir, readFile } from "node:fs/promises";
import pg from "pg";
import {
  describePgTarget,
  formatPgErrorHint,
  isPgConnectionError,
  pgClientConfig,
} from "./pg-config.mjs";
import { resolveDatabaseUrls } from "./resolve-database-url.mjs";

const resolved = resolveDatabaseUrls();
const url = resolved.url;
const unpooled = resolved.unpooled;
const files = (await readdir("migrations").catch(() => []))
  .filter((f) => f.endsWith(".sql"))
  .sort();

if (url === "" || files.length === 0) {
  console.log("migrate: nothing to do");
  process.exit(0);
}

console.log(`migrate: using ${resolved.source}`);
console.log(`migrate: connecting (${describePgTarget(unpooled)})`);
const client = new pg.Client(pgClientConfig(unpooled));

try {
  await client.connect();
} catch (error) {
  console.error(formatPgErrorHint(error, unpooled));
  // Soft signal for build.mjs: connection problems should not block a
  // marketing-only deploy when the temporary DB URL is misconfigured.
  process.exit(isPgConnectionError(error) ? 10 : 1);
}

try {
  await client.query("set lock_timeout = '60s'");
  await client.query("set statement_timeout = '120s'");

  // Prefer try-lock so a stuck parallel build cannot hang Vercel forever.
  let locked = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    const row = await client.query("select pg_try_advisory_lock(7272741) as ok");
    if (row.rows[0]?.ok) {
      locked = true;
      break;
    }
    console.log(`migrate: waiting for advisory lock (attempt ${attempt + 1}/30)`);
    await new Promise((r) => setTimeout(r, 2000));
  }
  if (!locked) {
    console.error("migrate: could not acquire advisory lock after 60s");
    process.exit(1);
  }

  await client.query(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set(
    (await client.query("select name from schema_migrations")).rows.map((r) => r.name),
  );
  for (const file of files.filter((f) => !done.has(f))) {
    await client.query("begin");
    try {
      await client.query(await readFile(`migrations/${file}`, "utf8"));
      await client.query("insert into schema_migrations (name) values ($1)", [file]);
      await client.query("commit");
      console.log(`migrate: applied ${file}`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
  console.log("migrate: up to date");
} catch (error) {
  console.error(formatPgErrorHint(error, unpooled));
  process.exit(isPgConnectionError(error) ? 10 : 1);
} finally {
  try {
    await client.query("select pg_advisory_unlock(7272741)");
  } catch {
    // ignore unlock errors on dead connections
  }
  await client.end().catch(() => undefined);
}
